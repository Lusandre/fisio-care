import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { AuthService } from '../core/auth/auth.service';
import { toFriendlyNetworkError } from '../core/network/network-status.service';
import { MESSAGE_TEMPLATE_REPOSITORY } from '../core/repositories/message-template.repository';
import {
  CreateMessageTemplateDto,
  DEFAULT_SYSTEM_MESSAGE_TEMPLATES,
  MessageTemplate,
  MessageTemplateVariables,
  SystemMessageTemplateKey,
  UpdateMessageTemplateDto,
} from '../models/message-template.models';

const LOCAL_CACHE_KEY = 'fisio_message_templates_fallback_v1';

@Injectable({
  providedIn: 'root',
})
export class MessageTemplateService {
  private readonly repository = inject(MESSAGE_TEMPLATE_REPOSITORY);
  private readonly auth = inject(AuthService);

  private readonly templatesSignal = signal<MessageTemplate[]>(this.loadLocalFallback());
  private readonly loadingSignal = signal(false);
  private readonly savingIdSignal = signal<string | null>(null);
  private readonly errorMessageSignal = signal<string | null>(null);
  private readonly usingLocalFallbackSignal = signal(false);

  readonly templates = this.templatesSignal.asReadonly();
  readonly loading = this.loadingSignal.asReadonly();
  readonly savingId = this.savingIdSignal.asReadonly();
  readonly errorMessage = this.errorMessageSignal.asReadonly();
  readonly usingLocalFallback = this.usingLocalFallbackSignal.asReadonly();

  readonly activeTemplates = computed(() =>
    this.templatesSignal().filter((tpl) => tpl.isActive),
  );

  readonly confirmationTemplates = computed(() =>
    this.templatesSignal().filter((tpl) => tpl.category === 'confirmacion_cita'),
  );

  readonly whatsappTemplates = computed(() =>
    this.templatesSignal().filter((tpl) => tpl.category === 'whatsapp'),
  );

  constructor() {
    effect(() => {
      if (this.auth.isAuthenticated()) {
        void this.reload();
      }
    });
  }

  async reload(): Promise<void> {
    this.loadingSignal.set(true);
    this.errorMessageSignal.set(null);

    try {
      const loaded = await this.repository.loadTemplates();
      if (loaded.length > 0) {
        this.templatesSignal.set(loaded);
        this.saveLocalFallback(loaded);
        this.usingLocalFallbackSignal.set(false);
      } else {
        this.templatesSignal.set(this.cloneDefaults());
        this.usingLocalFallbackSignal.set(false);
      }
    } catch {
      this.usingLocalFallbackSignal.set(true);
      this.templatesSignal.set(this.loadLocalFallback());
    } finally {
      this.loadingSignal.set(false);
    }
  }

  getTemplateByKey(key: SystemMessageTemplateKey): MessageTemplate | undefined {
    return this.templatesSignal().find((tpl) => tpl.templateKey === key);
  }

  async saveTemplate(id: string, dto: UpdateMessageTemplateDto): Promise<boolean> {
    this.savingIdSignal.set(id);
    this.errorMessageSignal.set(null);

    try {
      if (this.usingLocalFallbackSignal()) {
        const updated = this.templatesSignal().map((tpl) =>
          tpl.id === id
            ? {
                ...tpl,
                name: dto.name.trim(),
                category: dto.category,
                description: dto.description.trim(),
                body: dto.body.trim(),
                isActive: dto.isActive,
                updatedAt: new Date().toISOString(),
              }
            : tpl,
        );
        this.templatesSignal.set(updated);
        this.saveLocalFallback(updated);
        return true;
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        this.errorMessageSignal.set(
          'Sin conexión a internet. Verifica tu conexión e intenta nuevamente.',
        );
        return false;
      }

      const saved = await this.repository.updateTemplate(id, dto);
      const next = this.templatesSignal().map((tpl) => (tpl.id === id ? saved : tpl));
      this.templatesSignal.set(next);
      this.saveLocalFallback(next);
      return true;
    } catch (err) {
      this.errorMessageSignal.set(
        toFriendlyNetworkError(err, 'No se pudo guardar la plantilla.'),
      );
      return false;
    } finally {
      this.savingIdSignal.set(null);
    }
  }

  async createCustomTemplate(dto: CreateMessageTemplateDto): Promise<MessageTemplate | null> {
    this.savingIdSignal.set('__creating__');
    this.errorMessageSignal.set(null);

    try {
      if (this.usingLocalFallbackSignal()) {
        const created: MessageTemplate = {
          id: `custom-${Date.now()}`,
          templateKey: null,
          name: dto.name.trim(),
          category: dto.category,
          description: dto.description.trim(),
          body: dto.body.trim(),
          isSystem: false,
          isActive: dto.isActive,
          sortOrder: 100,
          updatedAt: new Date().toISOString(),
        };
        const next = [...this.templatesSignal(), created];
        this.templatesSignal.set(next);
        this.saveLocalFallback(next);
        return created;
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        this.errorMessageSignal.set(
          'Sin conexión a internet. Verifica tu conexión e intenta nuevamente.',
        );
        return null;
      }

      const created = await this.repository.createTemplate(dto);
      const next = [...this.templatesSignal(), created];
      this.templatesSignal.set(next);
      this.saveLocalFallback(next);
      return created;
    } catch (err) {
      this.errorMessageSignal.set(
        toFriendlyNetworkError(err, 'No se pudo crear la plantilla.'),
      );
      return null;
    } finally {
      this.savingIdSignal.set(null);
    }
  }

  async deleteCustomTemplate(id: string): Promise<boolean> {
    const target = this.templatesSignal().find((tpl) => tpl.id === id);
    if (!target || target.isSystem) return false;

    this.savingIdSignal.set(id);
    this.errorMessageSignal.set(null);

    try {
      if (!this.usingLocalFallbackSignal()) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          this.errorMessageSignal.set(
            'Sin conexión a internet. Verifica tu conexión e intenta nuevamente.',
          );
          return false;
        }
        await this.repository.deleteTemplate(id);
      }
      const next = this.templatesSignal().filter((tpl) => tpl.id !== id);
      this.templatesSignal.set(next);
      this.saveLocalFallback(next);
      return true;
    } catch (err) {
      this.errorMessageSignal.set(
        toFriendlyNetworkError(err, 'No se pudo eliminar la plantilla.'),
      );
      return false;
    } finally {
      this.savingIdSignal.set(null);
    }
  }

  async resetSystemTemplate(template: MessageTemplate): Promise<boolean> {
    if (!template.templateKey) return false;
    const defaultTpl = DEFAULT_SYSTEM_MESSAGE_TEMPLATES.find(
      (item) => item.templateKey === template.templateKey,
    );
    if (!defaultTpl) return false;

    return this.saveTemplate(template.id, {
      name: defaultTpl.name,
      category: defaultTpl.category,
      description: defaultTpl.description,
      body: defaultTpl.body,
      isActive: true,
    });
  }

  renderMessage(body: string, variables: Partial<MessageTemplateVariables>): string {
    const replacements: MessageTemplateVariables = {
      paciente: variables.paciente?.trim() || 'paciente',
      fecha: variables.fecha?.trim() || '',
      hora: variables.hora?.trim() || '',
      terapeuta: variables.terapeuta?.trim() || 'nuestro equipo',
      terapia: variables.terapia?.trim() || 'fisioterapia',
      clinica: variables.clinica?.trim() || 'Somos Fisio',
    };

    return body.replace(/\{\{\s*(paciente|fecha|hora|terapeuta|terapia|clinica)\s*\}\}/gi, (_, rawKey: string) => {
      const key = rawKey.toLowerCase() as keyof MessageTemplateVariables;
      return replacements[key] ?? '';
    });
  }

  formatIsoDateToDisplay(isoDate: string): string {
    const parts = isoDate.split('-');
    if (parts.length !== 3) return isoDate;
    const [year, month, day] = parts;
    return `${day}/${month}/${year}`;
  }

  private cloneDefaults(): MessageTemplate[] {
    return DEFAULT_SYSTEM_MESSAGE_TEMPLATES.map((item) => ({ ...item }));
  }

  private loadLocalFallback(): MessageTemplate[] {
    try {
      const raw = localStorage.getItem(LOCAL_CACHE_KEY);
      if (!raw) return this.cloneDefaults();
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed) || parsed.length === 0) return this.cloneDefaults();
      return parsed as MessageTemplate[];
    } catch {
      return this.cloneDefaults();
    }
  }

  private saveLocalFallback(templates: MessageTemplate[]): void {
    try {
      localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(templates));
    } catch {
      // Ignorar errores de almacenamiento
    }
  }
}
