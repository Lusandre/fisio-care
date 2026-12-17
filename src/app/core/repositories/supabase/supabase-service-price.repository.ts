import { Injectable, inject } from '@angular/core';
import {
  CreateServicePriceDto,
  ServicePrice,
  ServicePriceCategory,
  UpdateServicePriceDto,
} from '../../../models/service-price.models';
import { ServicePriceRepository } from '../service-price.repository';
import { SupabaseClientService } from './supabase-client.service';

@Injectable({
  providedIn: 'root',
})
export class SupabaseServicePriceRepository implements ServicePriceRepository {
  private readonly supabase = inject(SupabaseClientService).client;

  async loadServicePrices(): Promise<ServicePrice[]> {
    const { data, error } = await this.supabase
      .from('service_prices')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => this.mapRow(row));
  }

  async createServicePrice(dto: CreateServicePriceDto): Promise<ServicePrice> {
    const { data, error } = await this.supabase
      .from('service_prices')
      .insert({
        name: dto.name.trim(),
        category: dto.category,
        description: dto.description.trim(),
        price_usd: this.normalizePrice(dto.priceUsd),
        is_separate_from_conventional: dto.isSeparateFromConventional,
        is_system: false,
        is_active: dto.isActive,
        sort_order: 100,
      })
      .select('*')
      .single();

    if (error) throw new Error(error.message);
    return this.mapRow(data);
  }

  async updateServicePrice(id: string, dto: UpdateServicePriceDto): Promise<ServicePrice> {
    const { data, error } = await this.supabase
      .from('service_prices')
      .update({
        name: dto.name.trim(),
        category: dto.category,
        description: dto.description.trim(),
        price_usd: this.normalizePrice(dto.priceUsd),
        is_separate_from_conventional: dto.isSeparateFromConventional,
        is_active: dto.isActive,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select('*')
      .single();

    if (error) throw new Error(error.message);
    return this.mapRow(data);
  }

  async deleteServicePrice(id: string): Promise<void> {
    const { error } = await this.supabase
      .from('service_prices')
      .delete()
      .eq('id', id)
      .eq('is_system', false);

    if (error) throw new Error(error.message);
  }

  private normalizePrice(value: number): number {
    if (!Number.isFinite(value) || value < 0) return 0;
    return Number(value.toFixed(2));
  }

  private mapRow(row: Record<string, unknown>): ServicePrice {
    return {
      id: row['id'] as string,
      serviceKey: (row['service_key'] as string | null) ?? null,
      name: (row['name'] as string) ?? '',
      category: ((row['category'] as string) ?? 'sesion') as ServicePriceCategory,
      description: (row['description'] as string) ?? '',
      priceUsd: Number(row['price_usd'] ?? 0),
      isSeparateFromConventional: Boolean(row['is_separate_from_conventional']),
      isSystem: Boolean(row['is_system']),
      isActive: row['is_active'] === undefined ? true : Boolean(row['is_active']),
      sortOrder: Number(row['sort_order'] ?? 0),
      updatedAt: (row['updated_at'] as string) ?? new Date().toISOString(),
    };
  }
}
