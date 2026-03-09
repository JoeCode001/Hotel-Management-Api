
import { prisma } from '../config/db.js';
import bcrypt from "bcryptjs";

// @desc  Get all guests
// @route GET /api/guests
const getGuests = async (req, res) => {
  try {
    const { search, page = 1, limit = 20 } = req.query;
    const where = { role: 'guest', isActive: true };

    if (search) {
      where.OR = [
        { firstName: { contains: search, mode: 'insensitive' } },
        { lastName:  { contains: search, mode: 'insensitive' } },
        { email:     { contains: search, mode: 'insensitive' } },
        { phone:     { contains: search, mode: 'insensitive' } }
      ];
    }

    const skip = (Number(page) - 1) * Number(limit);
    const [guests, total] = await Promise.all([
      prisma.user.findMany({
        where,
        omit: { password: true },
        orderBy: { createdAt: 'desc' },
        skip,
        take: Number(limit)
      }),
      prisma.user.count({ where })
    ]);

    res.json({ success: true, total, page: Number(page), pages: Math.ceil(total / limit), data: guests });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc  Get guest + booking history
// @route GET /api/guests/:id
const getGuest = async (req, res) => {
  try {
    const guest = await prisma.user.findUnique({
      where: { id: req.params.id },
      omit:  { password: true }
    });
    if (!guest || guest.role !== 'guest') {
      return res.status(404).json({ success: false, message: 'Guest not found' });
    }

    const bookings = await prisma.booking.findMany({
      where:   { guestId: guest.id },
      include: { room: { select: { roomNumber: true, type: true, floor: true, pricePerNight: true } } },
      orderBy: { createdAt: 'desc' },
      take:    10
    });

    res.json({ success: true, data: { guest, bookings } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc  Register guest manually (receptionist)
// @route POST /api/guests
const createGuest = async (req, res) => {
  try {
    const { firstName, lastName, email, phone, idType, idNumber, address } = req.body;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return res.status(400).json({ success: false, message: 'Email already registered' });

    // Default password = phone number
    const hashed = await bcrypt.hash(phone, 12);
    const guest = await prisma.user.create({
      data: { firstName, lastName, email, phone, password: hashed, idType, idNumber, address, role: 'guest' }
    });

    const { password, ...safeGuest } = guest;
    res.status(201).json({ success: true, message: "Guest created. Default password is their phone number.", data: safeGuest });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc  Update guest
// @route PUT /api/guests/:id
const updateGuest = async (req, res) => {
  try {
    const { firstName, lastName, phone, idType, idNumber, address } = req.body;
    const guest = await prisma.user.update({
      where: { id: req.params.id },
      data:  { firstName, lastName, phone, idType, idNumber, address },
      omit:  { password: true }
    });
    res.json({ success: true, data: guest });
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ success: false, message: 'Guest not found' });
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc  Dashboard stats
// @route GET /api/guests/dashboard/stats
const getDashboardStats = async (req, res) => {
  try {
    const today     = new Date(); today.setHours(0, 0, 0, 0);
    const tomorrow  = new Date(today); tomorrow.setDate(tomorrow.getDate() + 1);

    const [totalGuests, totalBookings, checkedInToday, checkoutsToday, pendingPayments, revenue] = await Promise.all([
      prisma.user.count({ where: { role: 'guest', isActive: true } }),
      prisma.booking.count({ where: { status: { not: 'cancelled' } } }),
      prisma.booking.count({ where: { status: 'checked_in' } }),
      prisma.booking.count({ where: { actualCheckOut: { gte: today, lt: tomorrow } } }),
      prisma.booking.count({ where: { paymentStatus: { in: ['unpaid', 'partial'] }, status: { not: 'cancelled' } } }),
      prisma.booking.aggregate({ where: { paymentStatus: 'paid' }, _sum: { amountPaid: true } })
    ]);

    res.json({
      success: true,
      data: {
        totalGuests,
        totalBookings,
        checkedInToday,
        checkoutsToday,
        pendingPayments,
        totalRevenue: Number(revenue._sum.amountPaid || 0)
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export { getGuests, getGuest, createGuest, updateGuest, getDashboardStats };
