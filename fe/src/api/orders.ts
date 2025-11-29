import axios from './axiosInstance';
import { CheckoutRequestItem, OrderSummary } from '../types';

export type CheckoutPayload = {
  items: CheckoutRequestItem[];
  discountCode?: string;
  paymentMethod?: string;
  notes?: string;
};

export async function checkout(payload: CheckoutPayload) {
  const { data } = await axios.post('/orders/checkout', payload);
  return data;
}

export async function fetchMyOrders() {
  const { data } = await axios.get<OrderSummary[]>('/orders/me');
  return data;
}

export async function fetchOrderById(orderId: string) {
  const { data } = await axios.get<OrderSummary>(`/orders/${orderId}`);
  return data;
}

export async function fetchAllOrders(params?: {
  search?: string;
  paymentStatus?: number;
  orderStatus?: number;
}) {
  const { data } = await axios.get<OrderSummary[]>('/orders', { params });
  return data;
}

export type PaymentConfirmationPayload = {
  amount?: number;
  currency?: string;
  provider?: string;
  transactionId?: string;
  paidAt?: string;
};

export async function confirmPayment(orderId: string, payload: PaymentConfirmationPayload) {
  const { data } = await axios.post<OrderSummary>(`/orders/${orderId}/confirm-payment`, payload);
  return data;
}

export async function userConfirmPayment(orderId: string) {
  const { data } = await axios.post<OrderSummary>(`/orders/${orderId}/user-confirm-payment`);
  return data;
}

