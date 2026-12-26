import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { SwUpdate, VersionEvent } from '@angular/service-worker';
import { Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { PwaUpdateService } from './pwa-update.service';

describe('PwaUpdateService', () => {
  it('does nothing when SwUpdate is disabled', () => {
    TestBed.configureTestingModule({
      providers: [
        PwaUpdateService,
        { provide: SwUpdate, useValue: { isEnabled: false } },
      ],
    });

    const service = TestBed.inject(PwaUpdateService);
    expect(service.updateAvailable()).toBe(false);
    expect(service.updating()).toBe(false);
  });

  it('marks updateAvailable on VERSION_READY and supports dismiss & applyUpdate', async () => {
    const versionUpdates$ = new Subject<VersionEvent>();
    const activateUpdate = vi.fn().mockResolvedValue(true);
    const checkForUpdate = vi.fn().mockResolvedValue(false);
    const reload = vi.fn();

    const docMock = {
      visibilityState: 'visible',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      location: { reload },
    };

    TestBed.configureTestingModule({
      providers: [
        PwaUpdateService,
        {
          provide: SwUpdate,
          useValue: {
            isEnabled: true,
            versionUpdates: versionUpdates$.asObservable(),
            activateUpdate,
            checkForUpdate,
          },
        },
        { provide: DOCUMENT, useValue: docMock },
      ],
    });

    const service = TestBed.inject(PwaUpdateService);
    expect(service.updateAvailable()).toBe(false);

    versionUpdates$.next({ type: 'VERSION_DETECTED' } as VersionEvent);
    expect(service.updateAvailable()).toBe(false);

    versionUpdates$.next({ type: 'VERSION_READY' } as VersionEvent);
    expect(service.updateAvailable()).toBe(true);

    service.dismiss();
    expect(service.updateAvailable()).toBe(false);

    await service.applyUpdate();
    expect(activateUpdate).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('resets updating flag when activateUpdate rejects', async () => {
    const versionUpdates$ = new Subject<VersionEvent>();
    const activateUpdate = vi.fn().mockRejectedValue(new Error('SW failed'));

    TestBed.configureTestingModule({
      providers: [
        PwaUpdateService,
        {
          provide: SwUpdate,
          useValue: {
            isEnabled: true,
            versionUpdates: versionUpdates$.asObservable(),
            activateUpdate,
            checkForUpdate: vi.fn().mockResolvedValue(false),
          },
        },
      ],
    });

    const service = TestBed.inject(PwaUpdateService);
    await service.applyUpdate();
    expect(service.updating()).toBe(false);
  });
});
