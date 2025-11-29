export type Venue = {
  id: string;
  name: string;
  addressLine1?: string;
  addressLine2?: string;
  ward?: string;
  district?: string;
  city?: string;
  province?: string;
  country?: string;
  postalCode?: string;
  capacity?: number;
  mapUrl?: string;
};

export type Organizer = {
  id: string;
  name: string;
  contactEmail?: string;
  contactPhone?: string;
  website?: string;
  description?: string;
  ownerUserId?: string;
  ownerUserEmail?: string;
};

export type Category = {
  id: string;
  name: string;
  description?: string;
};

export type TicketType = {
  id: string;
  eventId: string;
  name: string;
  description?: string;
  price: number;
  quantityTotal: number;
  quantitySold: number;
  salesStart?: string;
  salesEnd?: string;
  isActive: boolean;
};

export type EventListItem = {
  id: string;
  name: string;
  slug?: string;
  coverImageUrl?: string;
  startTime: string;
  endTime: string;
  venueName: string;
  organizerName: string;
  categoryName?: string;
  status: number;
};

export type EventDetail = {
  id: string;
  name: string;
  slug?: string;
  description?: string;
  startTime: string;
  endTime: string;
  status: number;
  coverImageUrl?: string;
  venueId: string;
  venueName: string;
  venueAddress?: string;
  venueMapUrl?: string;
  organizerId: string;
  organizerName: string;
  categoryId?: string;
  categoryName?: string;
  ticketTypes: TicketType[];
};

export type Pagination<T> = {
  items: T[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
  };
};

export type CheckoutAttendee = {
  fullName: string;
  email?: string;
  phone?: string;
};

export type CheckoutRequestItem = {
  ticketTypeId: string;
  quantity: number;
  seatIds?: number[];
  attendees: CheckoutAttendee[];
};

export type CheckoutResponse = {
  id: string;
  totalAmount: number;
};

export type OrderPayment = {
  id: string;
  amount: number;
  currency: string;
  provider: string;
  transactionId?: string;
  status: number;
  paidAt?: string;
};

export type OrderAttendee = {
  id: string;
  fullName: string;
  email?: string;
  phone?: string;
  ticketCode: string;
  checkedInAt?: string;
};

export type OrderItem = {
  id: string;
  ticketTypeId: string;
  ticketTypeName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  attendees: OrderAttendee[];
};

export type OrderSummary = {
  id: string;
  buyerEmail: string;
  createdAt: string;
  status: number;
  paymentStatus: number;
  userPaymentConfirmed: boolean;
  userPaymentConfirmedAt?: string;
  totalAmount: number;
  discountCode?: string;
  notes?: string;
  items: OrderItem[];
  payments: OrderPayment[];
};

export type AdminOverviewStats = {
  totalRevenue: number;
  ordersPaid: number;
  ordersPending: number;
  ordersCancelled: number;
  ticketsSold: number;
  seatsAvailable: number;
  activeEvents: number;
  completedEvents: number;
  totalCustomers: number;
};

export type RevenueSeriesPoint = {
  date: string;
  revenue: number;
  orders: number;
};

export type RevenueSeriesResponse = {
  from: string;
  to: string;
  points: RevenueSeriesPoint[];
};

export type TopEventStats = {
  eventId: string;
  eventName: string;
  ticketsSold: number;
  revenue: number;
  startTime: string;
  endTime: string;
};

