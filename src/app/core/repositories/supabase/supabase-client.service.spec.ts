import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { SupabaseClientService } from './supabase-client.service';

describe('SupabaseClientService', () => {
  it('creates and exposes a singleton SupabaseClient with core APIs', () => {
    TestBed.configureTestingModule({});
    const service = TestBed.inject(SupabaseClientService);
    const sameInstance = TestBed.inject(SupabaseClientService);

    expect(service).toBe(sameInstance);
    expect(service.client).toBeDefined();
    expect(typeof service.client.from).toBe('function');
    expect(typeof service.client.rpc).toBe('function');
    expect(service.client.auth).toBeDefined();
    expect(service.client.storage).toBeDefined();
    expect(service.client.functions).toBeDefined();
  });
});
