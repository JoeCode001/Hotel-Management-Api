
import { v4 as uuidv4 } from 'uuid';
// Generate a unique booking reference like HTL-20241201-A3F2
const generateBookingRef = () => {
  const date = new Date();
  const dateStr = date.toISOString().slice(0, 10).replace(/-/g, '');
  const suffix = uuidv4().split('-')[0].toUpperCase().slice(0, 6);
  return `HTL-${dateStr}-${suffix}`;
};

// Calculate number of nights between two dates
const calculateNights = (checkIn, checkOut) => {
  const diff = new Date(checkOut) - new Date(checkIn);
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
};

// Calculate total with taxes (e.g., 7.5% VAT)
const calculateTotal = (pricePerNight, nights, taxRate = 0.075) => {
  const subTotal = pricePerNight * nights;
  const taxes = parseFloat((subTotal * taxRate).toFixed(2));
  const totalAmount = parseFloat((subTotal + taxes).toFixed(2));
  return { subTotal, taxes, totalAmount };
};

export { generateBookingRef, calculateNights, calculateTotal };
