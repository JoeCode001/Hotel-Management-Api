
import { prisma } from '../config/db.js';
import paystack from '../utils/paystack.js';
import { generateBookingRef, calculateNights, calculateTotal } from '../utils/helpers.js';  
// ─── Helper: check room availability ──────────────────────────────────────────
const isRoomAvailable = async (roomId, checkIn, checkOut, excludeId = null) => {
  const conflict = await prisma.booking.findFirst({
    where: {
      roomId,
      id:           excludeId ? { not: excludeId } : undefined,
      status:       { in: ['pending', 'confirmed', 'checked_in'] },
      checkInDate:  { lt: new Date(checkOut) },
      checkOutDate: { gt: new Date(checkIn) }
    }
  });
  return !conflict;
};

// ─── @route POST /api/bookings/online ─────────────────────────────────────────
const createOnlineBooking = async (req, res) => {
  try {
    const { roomId, checkInDate, checkOutDate, adults, children, specialRequests } = req.body;

    const room = await prisma.room.findUnique({ where: { id: roomId } });
    if (!room || !room.isActive) return res.status(404).json({ success: false, message: 'Room not found' });
    if (room.status === 'maintenance') return res.status(400).json({ success: false, message: 'Room is under maintenance' });

    const available = await isRoomAvailable(roomId, checkInDate, checkOutDate);
    if (!available) return res.status(409).json({ success: false, message: 'Room not available for selected dates' });

    const nights = calculateNights(checkInDate, checkOutDate);
    if (nights < 1) return res.status(400).json({ success: false, message: 'Invalid date range' });

    const { subTotal, taxes, totalAmount } = calculateTotal(Number(room.pricePerNight), nights);
    const bookingRef = generateBookingRef();

    // Initialize Paystack
    const paystackData = await paystack.initializeTransaction({
      email: req.user.email,
      amount: totalAmount,
      reference: bookingRef,
      metadata: { guestId: req.user.id, roomId, checkInDate, checkOutDate, bookingRef },
      callbackUrl: `${process.env.FRONTEND_URL}/payment/verify?ref=${bookingRef}`
    });

    const booking = await prisma.booking.create({
      data: {
        bookingRef,
        guestId:       req.user.id,
        roomId,
        bookedById:    req.user.id,
        bookingSource: 'online',
        checkInDate:   new Date(checkInDate),
        checkOutDate:  new Date(checkOutDate),
        adults:        adults || 1,
        children:      children || 0,
        numberOfNights: nights,
        pricePerNight: room.pricePerNight,
        subTotal,
        taxes,
        totalAmount,
        specialRequests,
        status:             'pending',
        paymentStatus:      'unpaid',
        paymentMethod:      'paystack',
        paystackRef:        bookingRef,
        paystackAccessCode: paystackData.data.access_code
      }
    });

    res.status(201).json({
      success: true,
      message: 'Booking initiated. Complete payment to confirm.',
      data: {
        booking,
        paymentUrl:  paystackData.data.authorization_url,
        accessCode:  paystackData.data.access_code
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── @route POST /api/bookings/verify-payment ─────────────────────────────────
const verifyPayment = async (req, res) => {
  try {
    const { reference } = req.body;
    if (!reference) return res.status(400).json({ success: false, message: 'Reference required' });

    const booking = await prisma.booking.findUnique({
      where: { bookingRef: reference },
      include: { room: true }
    });
    if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
    if (booking.paymentStatus === 'paid') {
      return res.json({ success: true, message: 'Booking already confirmed', data: booking });
    }

    const paystackRes = await paystack.verifyTransaction(reference);
    if (paystackRes.data.status !== 'success') {
      return res.status(400).json({ success: false, message: 'Payment not successful', data: paystackRes.data });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const b = await tx.booking.update({
        where: { id: booking.id },
        data: {
          status:        'confirmed',
          paymentStatus: 'paid',
          amountPaid:    paystackRes.data.amount / 100,
          paidAt:        new Date(),
          transactionId: String(paystackRes.data.id)
        }
      });
      await tx.room.update({ where: { id: booking.roomId }, data: { status: 'reserved' } });
      return b;
    });

    res.json({ success: true, message: 'Payment verified. Booking confirmed!', data: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── @route POST /api/bookings/receptionist ───────────────────────────────────
const createReceptionistBooking = async (req, res) => {
  try {
    const { guestId, roomId, checkInDate, checkOutDate, adults, children, paymentMethod, specialRequests, amountPaid } = req.body;

    const [guest, room] = await Promise.all([
      prisma.user.findUnique({ where: { id: guestId } }),
      prisma.room.findUnique({ where: { id: roomId } })
    ]);
    if (!guest) return res.status(404).json({ success: false, message: 'Guest not found' });
    if (!room || !room.isActive) return res.status(404).json({ success: false, message: 'Room not found' });
    if (room.status === 'maintenance') return res.status(400).json({ success: false, message: 'Room is under maintenance' });

    const available = await isRoomAvailable(roomId, checkInDate, checkOutDate);
    if (!available) return res.status(409).json({ success: false, message: 'Room not available for selected dates' });

    const nights = calculateNights(checkInDate, checkOutDate);
    const { subTotal, taxes, totalAmount } = calculateTotal(Number(room.pricePerNight), nights);
    const bookingRef = generateBookingRef();
    const paid = amountPaid || 0;
    const payStatus = paid >= totalAmount ? 'paid' : paid > 0 ? 'partial' : 'unpaid';

    const booking = await prisma.$transaction(async (tx) => {
      const b = await tx.booking.create({
        data: {
          bookingRef,
          guestId,
          roomId,
          bookedById:    req.user.id,
          bookingSource: 'receptionist',
          checkInDate:   new Date(checkInDate),
          checkOutDate:  new Date(checkOutDate),
          adults:        adults || 1,
          children:      children || 0,
          numberOfNights: nights,
          pricePerNight: room.pricePerNight,
          subTotal,
          taxes,
          totalAmount,
          specialRequests,
          status:        'confirmed',
          paymentStatus: payStatus,
          paymentMethod: paymentMethod || 'cash',
          amountPaid:    paid,
          paidAt:        paid > 0 ? new Date() : null
        }
      });
      await tx.room.update({ where: { id: roomId }, data: { status: 'reserved' } });
      return b;
    });

    res.status(201).json({ success: true, message: 'Booking created successfully', data: booking });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── @route PATCH /api/bookings/:id/checkin ───────────────────────────────────
const checkIn = async (req, res) => {
  try {
    const booking = await prisma.booking.findUnique({ where: { id: req.params.id } });
    if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
    if (booking.status !== 'confirmed') {
      return res.status(400).json({ success: false, message: `Cannot check in. Status is '${booking.status}'` });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const b = await tx.booking.update({
        where: { id: booking.id },
        data: { status: 'checked_in', actualCheckIn: new Date() }
      });
      await tx.room.update({ where: { id: booking.roomId }, data: { status: 'occupied' } });
      return b;
    });

    res.json({ success: true, message: 'Guest checked in successfully', data: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── @route PATCH /api/bookings/:id/checkout ──────────────────────────────────
const checkOut = async (req, res) => {
  try {
    const { additionalCharges, paymentMethod, amountPaid } = req.body;
    const booking = await prisma.booking.findUnique({ where: { id: req.params.id } });
    if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
    if (booking.status !== 'checked_in') {
      return res.status(400).json({ success: false, message: `Cannot check out. Status is '${booking.status}'` });
    }

    let newTotal     = Number(booking.totalAmount) + (additionalCharges || 0);
    let newAmountPaid = Number(booking.amountPaid) + (amountPaid || 0);
    const payStatus  = newAmountPaid >= newTotal ? 'paid' : 'partial';

    const updated = await prisma.$transaction(async (tx) => {
      const b = await tx.booking.update({
        where: { id: booking.id },
        data: {
          status:         'checked_out',
          actualCheckOut: new Date(),
          totalAmount:    newTotal,
          amountPaid:     newAmountPaid,
          paymentStatus:  payStatus,
          paymentMethod:  paymentMethod || booking.paymentMethod
        }
      });
      await tx.room.update({ where: { id: booking.roomId }, data: { status: 'available' } });
      return b;
    });

    res.json({ success: true, message: 'Guest checked out successfully', data: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── @route PATCH /api/bookings/:id/cancel ────────────────────────────────────
const cancelBooking = async (req, res) => {
  try {
    const { reason } = req.body;
    const booking = await prisma.booking.findUnique({ where: { id: req.params.id } });
    if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });

    if (['checked_in', 'checked_out', 'cancelled'].includes(booking.status)) {
      return res.status(400).json({ success: false, message: `Cannot cancel a '${booking.status}' booking` });
    }
    if (req.user.role === 'guest' && booking.guestId !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const b = await tx.booking.update({
        where: { id: booking.id },
        data: { status: 'cancelled', cancelledAt: new Date(), cancelledById: req.user.id, cancelReason: reason }
      });
      await tx.room.update({ where: { id: booking.roomId }, data: { status: 'available' } });
      return b;
    });

    res.json({ success: true, message: 'Booking cancelled', data: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── @route GET /api/bookings ─────────────────────────────────────────────────
const getBookings = async (req, res) => {
  try {
    const { status, guestId, roomId, from, to, page = 1, limit = 20 } = req.query;
    const where = {};

    if (req.user.role === 'guest') where.guestId = req.user.id;
    else {
      if (guestId) where.guestId = guestId;
      if (roomId)  where.roomId  = roomId;
    }
    if (status) where.status = status;
    if (from || to) {
      where.checkInDate = {};
      if (from) where.checkInDate.gte = new Date(from);
      if (to)   where.checkInDate.lte = new Date(to);
    }

    const skip = (Number(page) - 1) * Number(limit);
    const [bookings, total] = await Promise.all([
      prisma.booking.findMany({
        where,
        include: {
          room:  { select: { roomNumber: true, type: true, floor: true } },
          guest: { select: { firstName: true, lastName: true, email: true, phone: true } }
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: Number(limit)
      }),
      prisma.booking.count({ where })
    ]);

    res.json({ success: true, total, page: Number(page), pages: Math.ceil(total / limit), data: bookings });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── @route GET /api/bookings/:id ─────────────────────────────────────────────
const getBooking = async (req, res) => {
  try {
    const booking = await prisma.booking.findUnique({
      where: { id: req.params.id },
      include: {
        room:      true,
        guest:     { select: { id: true, firstName: true, lastName: true, email: true, phone: true, idType: true, idNumber: true } },
        bookedBy:  { select: { id: true, firstName: true, lastName: true, role: true } }
      }
    });
    if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
    if (req.user.role === 'guest' && booking.guestId !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }
    res.json({ success: true, data: booking });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── @route POST /api/bookings/webhook/paystack ───────────────────────────────
const paystackWebhook = async (req, res) => {
  try {
    const crypto = require('crypto');
    const hash = crypto
      .createHmac('sha512', process.env.PAYSTACK_SECRET_KEY)
      .update(JSON.stringify(req.body))
      .digest('hex');

    if (hash !== req.headers['x-paystack-signature']) {
      return res.status(401).json({ message: 'Invalid signature' });
    }

    const { event, data } = req.body;

    if (event === 'charge.success') {
      const booking = await prisma.booking.findUnique({ where: { bookingRef: data.reference } });
      if (booking && booking.paymentStatus !== 'paid') {
        await prisma.$transaction(async (tx) => {
          await tx.booking.update({
            where: { id: booking.id },
            data: {
              status:        'confirmed',
              paymentStatus: 'paid',
              amountPaid:    data.amount / 100,
              paidAt:        new Date(),
              transactionId: String(data.id)
            }
          });
          await tx.room.update({ where: { id: booking.roomId }, data: { status: 'reserved' } });
        });
      }
    }

    res.status(200).json({ received: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export { createOnlineBooking, verifyPayment, createReceptionistBooking, checkIn, checkOut, cancelBooking, getBookings, getBooking, paystackWebhook };
