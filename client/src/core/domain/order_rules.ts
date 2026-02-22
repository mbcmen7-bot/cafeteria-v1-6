import { OrderStatus } from '../../lib/shared_mock_state';

export const VALID_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  'created': ['sent_to_kitchen', 'cancelled'],
  'sent_to_kitchen': ['preparing', 'cancelled'],
  'preparing': ['ready', 'cancelled'],
  'ready': ['served'],
  'served': ['paid'],
  'paid': [],
  'cancelled': []
};

export function isValidStatusTransition(oldStatus: OrderStatus, newStatus: OrderStatus): boolean {
  const validNext = VALID_TRANSITIONS[oldStatus];
  if (!validNext) return false;
  return validNext.includes(newStatus);
}

export function isOrderImmutable(status: OrderStatus): boolean {
  return status === 'paid' || status === 'cancelled';
}
