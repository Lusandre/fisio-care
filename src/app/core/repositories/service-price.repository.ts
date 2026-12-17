import { InjectionToken, inject } from '@angular/core';
import {
  CreateServicePriceDto,
  ServicePrice,
  UpdateServicePriceDto,
} from '../../models/service-price.models';
import { SupabaseServicePriceRepository } from './supabase/supabase-service-price.repository';

export interface ServicePriceRepository {
  loadServicePrices(): Promise<ServicePrice[]>;
  createServicePrice(dto: CreateServicePriceDto): Promise<ServicePrice>;
  updateServicePrice(id: string, dto: UpdateServicePriceDto): Promise<ServicePrice>;
  deleteServicePrice(id: string): Promise<void>;
}

export const SERVICE_PRICE_REPOSITORY = new InjectionToken<ServicePriceRepository>(
  'SERVICE_PRICE_REPOSITORY',
  {
    providedIn: 'root',
    factory: () => inject(SupabaseServicePriceRepository),
  },
);
