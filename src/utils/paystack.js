
import axios from 'axios';
const paystackAPI = axios.create({
  baseURL: process.env.PAYSTACK_BASE_URL || 'https://api.paystack.co',
  headers: {
    Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
    'Content-Type': 'application/json'
  }
});

// Initialize a Paystack transaction
const initializeTransaction = async ({ email, amount, reference, metadata, callbackUrl }) => {
  const response = await paystackAPI.post('/transaction/initialize', {
    email,
    amount: Math.round(amount * 100), // Paystack uses kobo (smallest currency unit)
    reference,
    metadata,
    callback_url: callbackUrl || `${process.env.FRONTEND_URL}/payment/verify`
  });
  return response.data;
};

// Verify a Paystack transaction
const verifyTransaction = async (reference) => {
  const response = await paystackAPI.get(`/transaction/verify/${reference}`);
  return response.data;
};

// Refund a transaction
const refundTransaction = async ({ transactionId, amount, reason }) => {
  const payload = { transaction: transactionId, reason };
  if (amount) payload.amount = Math.round(amount * 100);
  const response = await paystackAPI.post('/refund', payload);
  return response.data;
};

const paystack = {
  initializeTransaction,
  verifyTransaction,
  refundTransaction
};

export default paystack;