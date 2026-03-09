import { Router } from 'express';
const router = Router();
import { protect, authorize } from '../middleware/auth.js';
import { getGuests, getGuest, createGuest, updateGuest, getDashboardStats } from '../controllers/guestController.js';
import { createRoom, getRooms, getRoom, updateRoom, deleteRoom, checkAvailability, updateRoomStatus } from '../controllers/roomController.js';
import { createOnlineBooking, verifyPayment, createReceptionistBooking, checkIn, checkOut, cancelBooking, getBookings, getBooking, paystackWebhook } from '../controllers/bookingController.js';    
import { register, login, getMe, createStaff } from '../controllers/authController.js';    

// ──────────────────────────────────────────────
// AUTH ROUTES
// ──────────────────────────────────────────────
router.post('/auth/register',      register);
router.post('/auth/login',         login);
router.get ('/auth/me',            protect, getMe);
router.post('/auth/create-staff',  protect, authorize('admin'), createStaff);

// ──────────────────────────────────────────────
// ROOM ROUTES
// ──────────────────────────────────────────────
router.get ('/rooms/availability',          checkAvailability);      // public
router.get ('/rooms',                       getRooms);               // public
router.get ('/rooms/:id',                   getRoom);                // public
router.post('/rooms',                       protect, authorize('admin', 'receptionist'), createRoom);
router.put ('/rooms/:id',                   protect, authorize('admin', 'receptionist'), updateRoom);
router.delete('/rooms/:id',                 protect, authorize('admin'), deleteRoom);
router.patch('/rooms/:id/status',           protect, authorize('admin', 'receptionist'), updateRoomStatus);

// ──────────────────────────────────────────────
// BOOKING ROUTES
// ──────────────────────────────────────────────
// Webhook must be raw — no auth
router.post('/bookings/webhook/paystack',   paystackWebhook);

// Guest online booking
router.post('/bookings/online',             protect, authorize('guest'), createOnlineBooking);
router.post('/bookings/verify-payment',     protect, authorize('guest'), verifyPayment);

// Receptionist booking
router.post('/bookings/receptionist',       protect, authorize('admin', 'receptionist'), createReceptionistBooking);

// Check-in / Check-out
router.patch('/bookings/:id/checkin',       protect, authorize('admin', 'receptionist'), checkIn);
router.patch('/bookings/:id/checkout',      protect, authorize('admin', 'receptionist'), checkOut);

// Cancel
router.patch('/bookings/:id/cancel',        protect, cancelBooking);

// List & detail
router.get ('/bookings',                    protect, getBookings);
router.get ('/bookings/:id',                protect, getBooking);

// ──────────────────────────────────────────────
// GUEST MANAGEMENT ROUTES
// ──────────────────────────────────────────────
router.get ('/guests/dashboard/stats',      protect, authorize('admin', 'receptionist'), getDashboardStats);
router.get ('/guests',                      protect, authorize('admin', 'receptionist'), getGuests);
router.post('/guests',                      protect, authorize('admin', 'receptionist'), createGuest);
router.get ('/guests/:id',                  protect, authorize('admin', 'receptionist'), getGuest);
router.put ('/guests/:id',                  protect, authorize('admin', 'receptionist'), updateGuest);

export default router;