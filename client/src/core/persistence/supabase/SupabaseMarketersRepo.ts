import { supabase } from '@/lib/supabase';

export interface Marketer {
  id: string;
  parentId: string | null;
  ownerId: string;
  name: string;
  createdAt: Date;
  updatedAt: Date;
}

export class SupabaseMarketersRepo {
  async getAll(): Promise<Marketer[]> {
    const { data, error } = await supabase
      .from('marketers')
      .select('*')
      .order('created_at', { ascending: true });
    if (error) throw error;
    return (data || []).map(this.mapToMarketer);
  }

  async getById(id: string): Promise<Marketer | undefined> {
    const { data, error } = await supabase
      .from('marketers')
      .select('*')
      .eq('id', id)
      .single();
    if (error) return undefined;
    return this.mapToMarketer(data);
  }

  async create(name: string, ownerId: string, parentId?: string): Promise<Marketer> {
    const { data, error } = await supabase
      .from('marketers')
      .insert({
        name,
        owner_id: ownerId,
        parent_id: parentId || null,
      })
      .select()
      .single();
    if (error) throw error;
    return this.mapToMarketer(data);
  }

  async getSubtree(rootId: string): Promise<Marketer[]> {
    // Recursively fetch all descendants using a CTE via RPC
    const { data, error } = await supabase.rpc('get_all_descendants', {
      p_marketer_id: rootId,
    });
    if (error) throw error;
    const ids: string[] = (data || []).map((row: any) => row.marketer_id);
    if (ids.length === 0) return [];
    const { data: marketers, error: mErr } = await supabase
      .from('marketers')
      .select('*')
      .in('id', ids);
    if (mErr) throw mErr;
    return (marketers || []).map(this.mapToMarketer);
  }

  private mapToMarketer(data: any): Marketer {
    return {
      id: data.id,
      parentId: data.parent_id,
      ownerId: data.owner_id,
      name: data.name,
      createdAt: new Date(data.created_at),
      updatedAt: new Date(data.updated_at),
    };
  }
}

export const supabaseMarketersRepo = new SupabaseMarketersRepo();
