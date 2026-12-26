import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, it, expect, beforeEach } from 'vitest';
import { AuthService, StaffRole } from '../../core/auth/auth.service';
import { SettingsPageComponent } from './settings-page.component';

describe('SettingsPageComponent', () => {
  let fixture: ComponentFixture<SettingsPageComponent>;
  let component: SettingsPageComponent;
  let roleSig: ReturnType<typeof signal<StaffRole | null>>;

  beforeEach(async () => {
    roleSig = signal<StaffRole | null>('admin');

    await TestBed.configureTestingModule({
      imports: [SettingsPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: { role: roleSig },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SettingsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should show all 3 tabs for admin role', () => {
    const internal = component as unknown as {
      visibleTabs: () => { label: string; route: string }[];
    };
    expect(component).toBeTruthy();
    expect(internal.visibleTabs()).toHaveLength(3);
  });

  it('should hide clinical catalogs tab for recepcion role', () => {
    roleSig.set('recepcion');
    fixture.detectChanges();

    const internal = component as unknown as {
      visibleTabs: () => { route: string }[];
    };
    const routes = internal.visibleTabs().map((t) => t.route);
    expect(routes).toEqual(['/configuracion/mensajes', '/configuracion/sesiones']);
  });

  it('should return empty tabs when role is null or fisioterapeuta', () => {
    const internal = component as unknown as { visibleTabs: () => unknown[] };

    roleSig.set('fisioterapeuta');
    expect(internal.visibleTabs()).toEqual([]);

    roleSig.set(null);
    expect(internal.visibleTabs()).toEqual([]);
  });
});
