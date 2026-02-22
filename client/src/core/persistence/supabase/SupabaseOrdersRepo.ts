import { supabase } from '@/lib/supabase';
import type { IOrdersRepo } from '../contracts/IOrdersRepo';
import type { Order, OrderStatus } from '../../../lib/shared_mock_state';

export class SupabaseOrdersRepo implements IOrdersRepo {
  async getAll(): Promise<Order[]> {
    const { data, error } = await supabase
      .from('orders')
      .select('*, order_items(*)');
    
    if (error) throw error;
    return (data || []).map(this.mapToOrder);
  }

  async getById(orderId: string): Promise<Order | undefined> {
    const { data, error } = await supabase
      .from('orders')
      .select('*, order_items(*)')
      .eq('id', orderId)
      .single();
    
    if (error) return undefined;
    return this.mapToOrder(data);
  }

  async getByCafeteriaId(cafeteriaId: string): Promise<Order[]> {
    const { data, error } = await supabase
      .from('orders')
      .select('*, order_items(*)')
      .eq('cafeteria_id', cafeteriaId);
    
    if (error) throw error;
    return (data || []).map(this.mapToOrder);
  }

  async create(order: Order): Promise<Order> {
    const { items, ...orderData } = order;
    
    // Insert order
    const { data: orderResult, error: orderError } = await supabase
      .from('orders')
      .insert({
        id: orderData.id,
        session_id: orderData.sessionId,
        cafeteria_id: orderData.cafeteriaId,
        status: orderData.status,
        total_amount: orderData.total,
        table_code: orderData.table_code,
        table_number_display: orderData.table_number_display
      })
      .select()
      .single();

    if (orderError) throw orderError;

    // Insert order items
    const orderItems = items.map(item => ({
      id: 'item_' + Math.random().toString(36).substr(2, 9),
      order_id: orderData.id,
      menu_item_id: item.menuItemId,
      name: item.name,
      price: item.price,
      quantity: item.quantity,
      notes: item.notes
    }));

    const { error: itemsError } = await supabase
      .from('order_items')
      .insert(orderItems);

    if (itemsError) throw itemsError;

    return order;
  }

  async updateStatus(orderId: string, newStatus: OrderStatus): Promise<Order | undefined> {
    const { data, error } = await supabase
      .from('orders')
      .update({ status: newStatus })
      .eq('id', orderId)
      .select('*, order_items(*)')
      .single();

    if (error) return undefined;
    return this.mapToOrder(data);
  }

  private mapToOrder(data: Record<string, unknown>): Order {
    return {
      id: data.id as string,
      sessionId: data.session_id as string,
      cafeteriaId: data.cafeteria_id as string,
      status: data.status as OrderStatus,
      total: Number(data.total_amount),
      createdAt: new Date(data.created_at as string),
      table_code: data.table_code as string | undefined,
      table_number_display: data.table_number_display as string | undefined,
      items: ((data.order_items as Record<string, unknown>[] | null) || []).map((item) => ({
        menuItemId: item.menu_item_id as string,
        name: item.name as string,
        price: Number(item.price),
        quantity: item.quantity as number,
        notes: item.notes as string | undefined
      }))
    };
  }
}
