
import { prisma } from '../config/db.js';
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken"

const signToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRE || '7d' });

const safeUser = ({ password, ...rest }) => rest;

// @desc  Register a guest
// @route POST /api/auth/register
const register = async (req, res) => {
  try {
    const { firstName, lastName, email, phone, password, idType, idNumber, address } = req.body;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return res.status(400).json({ success: false, message: 'Email already registered' });

    const hashed = await bcrypt.hash(password, 12);
    const user = await prisma.user.create({
      data: { firstName, lastName, email, phone, password: hashed, idType, idNumber, address, role: 'guest' }
    });

    const token = signToken(user.id);
    res.status(201).json({ success: true, token, data: safeUser(user) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc  Login (all roles)
// @route POST /api/auth/login
const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ success: false, message: 'Provide email and password' });

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }
    if (!user.isActive) return res.status(403).json({ success: false, message: 'Account deactivated' });

    const token = signToken(user.id);
    res.json({ success: true, token, data: safeUser(user) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc  Get current user
// @route GET /api/auth/me
const getMe = async (req, res) => {
  res.json({ success: true, data: safeUser(req.user) });
};

// @desc  Create staff — admin only
// @route POST /api/auth/create-staff
const createStaff = async (req, res) => {
  try {
    const { firstName, lastName, email, phone, password, role } = req.body;
    if (!['receptionist', 'admin'].includes(role)) {
      return res.status(400).json({ success: false, message: 'Role must be receptionist or admin' });
    }
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return res.status(400).json({ success: false, message: 'Email already registered' });

    const hashed = await bcrypt.hash(password, 12);
    const user = await prisma.user.create({
      data: { firstName, lastName, email, phone, password: hashed, role }
    });
    res.status(201).json({ success: true, data: safeUser(user) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export { register, login, getMe, createStaff };