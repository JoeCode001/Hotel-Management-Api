
import { prisma } from '../config/db.js';

// @desc  Create room
// @route POST /api/rooms
const createRoom = async (req, res) => {
  try {
    const { roomNumber, type, floor, pricePerNight, maxOccupancy, amenities, description, images } = req.body;
    const room = await prisma.room.create({
      data: { roomNumber, type, floor, pricePerNight, maxOccupancy, amenities: amenities || [], description, images: images || [] }
    });
    res.status(201).json({ success: true, data: room });
  } catch (err) {
    if (err.code === 'P2002') return res.status(400).json({ success: false, message: 'Room number already exists' });
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc  Get all rooms
// @route GET /api/rooms
const getRooms = async (req, res) => {
  try {
    const { type, status, floor, minPrice, maxPrice } = req.query;
    const where = { isActive: true };

    if (type)   where.type   = type;
    if (status) where.status = status;
    if (floor)  where.floor  = Number(floor);
    if (minPrice || maxPrice) {
      where.pricePerNight = {};
      if (minPrice) where.pricePerNight.gte = Number(minPrice);
      if (maxPrice) where.pricePerNight.lte = Number(maxPrice);
    }

    const rooms = await prisma.room.findMany({ where, orderBy: [{ floor: 'asc' }, { roomNumber: 'asc' }] });
    res.json({ success: true, count: rooms.length, data: rooms });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc  Get single room
// @route GET /api/rooms/:id
const getRoom = async (req, res) => {
  try {
    const room = await prisma.room.findUnique({ where: { id: req.params.id } });
    if (!room) return res.status(404).json({ success: false, message: 'Room not found' });
    res.json({ success: true, data: room });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc  Update room
// @route PUT /api/rooms/:id
const updateRoom = async (req, res) => {
  try {
    const room = await prisma.room.update({
      where: { id: req.params.id },
      data: req.body
    });
    res.json({ success: true, data: room });
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ success: false, message: 'Room not found' });
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc  Soft delete room
// @route DELETE /api/rooms/:id
const deleteRoom = async (req, res) => {
  try {
    await prisma.room.update({ where: { id: req.params.id }, data: { isActive: false } });
    res.json({ success: true, message: 'Room deactivated' });
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ success: false, message: 'Room not found' });
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc  Check room availability for date range
// @route GET /api/rooms/availability?checkIn=&checkOut=&type=
const checkAvailability = async (req, res) => {
  try {
    const { checkIn, checkOut, type } = req.query;
    if (!checkIn || !checkOut) {
      return res.status(400).json({ success: false, message: 'Provide checkIn and checkOut dates' });
    }

    const checkInDate  = new Date(checkIn);
    const checkOutDate = new Date(checkOut);
    if (checkInDate >= checkOutDate) {
      return res.status(400).json({ success: false, message: 'checkOut must be after checkIn' });
    }

    // Find rooms with overlapping bookings
    const bookedRooms = await prisma.booking.findMany({
      where: {
        status: { in: ['pending', 'confirmed', 'checked_in'] },
        checkInDate:  { lt: checkOutDate },
        checkOutDate: { gt: checkInDate }
      },
      select: { roomId: true }
    });

    const bookedRoomIds = bookedRooms.map(b => b.roomId);

    const where = {
      isActive: true,
      status:   { not: 'maintenance' },
      id:       { notIn: bookedRoomIds.length ? bookedRoomIds : ['_none_'] }
    };
    if (type) where.type = type;

    const availableRooms = await prisma.room.findMany({ where, orderBy: { pricePerNight: 'asc' } });
    res.json({ success: true, count: availableRooms.length, data: availableRooms });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc  Update room status
// @route PATCH /api/rooms/:id/status
const updateRoomStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const allowed = ['available', 'maintenance', 'reserved'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ success: false, message: `Status must be one of: ${allowed.join(', ')}` });
    }
    const room = await prisma.room.update({ where: { id: req.params.id }, data: { status } });
    res.json({ success: true, data: room });
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ success: false, message: 'Room not found' });
    res.status(500).json({ success: false, message: err.message });
  }
};

export { createRoom, getRooms, getRoom, updateRoom, deleteRoom, checkAvailability, updateRoomStatus };