import { InjectionToken, inject } from '@angular/core';
import {
  CreateMessageTemplateDto,
  MessageTemplate,
  UpdateMessageTemplateDto,
} from '../../models/message-template.models';
import { SupabaseMessageTemplateRepository } from './supabase/supabase-message-template.repository';

export interface MessageTemplateRepository {
  loadTemplates(): Promise<MessageTemplate[]>;
  createTemplate(dto: CreateMessageTemplateDto): Promise<MessageTemplate>;
  updateTemplate(id: string, dto: UpdateMessageTemplateDto): Promise<MessageTemplate>;
  deleteTemplate(id: string): Promise<void>;
}

export const MESSAGE_TEMPLATE_REPOSITORY = new InjectionToken<MessageTemplateRepository>(
  'MESSAGE_TEMPLATE_REPOSITORY',
  {
    providedIn: 'root',
    factory: () => inject(SupabaseMessageTemplateRepository),
  },
);
