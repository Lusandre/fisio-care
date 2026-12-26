import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  ReferralSourceService,
  normalizeReferralText,
} from './referral-source.service';

describe('ReferralSourceService', () => {
  let service: ReferralSourceService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [ReferralSourceService],
    });
    service = TestBed.inject(ReferralSourceService);
  });

  it('normalizes referral text by trimming, removing accents, collapsing spaces, and stripping titles', () => {
    expect(normalizeReferralText('  Dr. Carlos   Pérez ')).toBe('carlos perez');
    expect(normalizeReferralText('Dra. María Gómez')).toBe('maria gomez');
    expect(normalizeReferralText('Lic. Ana   Sofía')).toBe('ana sofia');
    expect(normalizeReferralText('Ft. José Ángel')).toBe('jose angel');
    expect(normalizeReferralText('Instagram / Redes sociales')).toBe(
      'instagram / redes sociales',
    );
  });

  it('loads initial referral sources and orders activeSources by base type priority', () => {
    const active = service.activeSources();
    expect(active.length).toBeGreaterThanOrEqual(8);

    // Order must be: other -> social_media -> patient -> doctor
    const typeOrder = active.map((s) => s.type);
    const firstSocial = typeOrder.indexOf('social_media');
    const firstPatient = typeOrder.indexOf('patient');
    const firstDoctor = typeOrder.indexOf('doctor');

    expect(typeOrder[0]).toBe('other');
    expect(firstSocial).toBeGreaterThan(0);
    expect(firstPatient).toBeGreaterThan(firstSocial);
    expect(firstDoctor).toBeGreaterThan(firstPatient);
  });

  it('adds a new referral source with trimmed name and specialty', () => {
    const initialCount = service.sources().length;
    const added = service.addReferralSource(
      '  Dr. Pedro   Navarro  ',
      'doctor',
      '  Ortopedia  ',
    );

    expect(added.name).toBe('Dr. Pedro   Navarro');
    expect(added.type).toBe('doctor');
    expect(added.specialty).toBe('Ortopedia');
    expect(added.isActive).toBe(true);
    expect(added.id).toBeTruthy();
    expect(service.sources().length).toBe(initialCount + 1);
  });

  it('omits specialty when empty or whitespace-only', () => {
    const added = service.addReferralSource('Clínica del Este', 'other', '   ');
    expect(added.specialty).toBeUndefined();
  });

  it('returns existing source instead of duplicating when normalized name matches', () => {
    const initialCount = service.sources().length;
    // Matches existing 'Dr. Carlos Pérez' regardless of title, accents, or casing
    const duplicate = service.addReferralSource('carlos perez', 'doctor', 'Otra');

    expect(duplicate.id).toBe('ref-doc-1');
    expect(duplicate.name).toBe('Dr. Carlos Pérez');
    expect(service.sources().length).toBe(initialCount);
  });
});
