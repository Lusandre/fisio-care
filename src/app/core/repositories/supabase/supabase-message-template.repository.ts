import { Injectable, inject } from '@angular/core';
import {
  CreateMessageTemplateDto,
  MessageTemplate,
  MessageTemplateCategory,
  SystemMessageTemplateKey,
  UpdateMessageTemplateDto,
} from '../../../models/message-template.models';
import { MessageTemplateRepository } from '../message-template.repository';
import { SupabaseClientService } from './supabase-client.service';

@Injectable({
  providedIn: 'root',
})
export class SupabaseMessageTemplateRepository implements MessageTemplateRepository {
  private readonly supabase = inject(SupabaseClientService).client;

  async loadTemplates(): Promise<MessageTemplate[]> {
    const { data, error } = await this.supabase
      .from('message_templates')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => this.mapRow(row));
  }

  async createTemplate(dto: CreateMessageTemplateDto): Promise<MessageTemplate> {
    const { data, error } = await this.supabase
      .from('message_templates')
      .insert({
        name: dto.name.trim(),
        category: dto.category,
        description: dto.description.trim(),
        body: dto.body.trim(),
        is_system: false,
        is_active: dto.isActive,
        sort_order: 100,
      })
      .select('*')
      .single();

    if (error) throw new Error(error.message);
    return this.mapRow(data);
  }

  async updateTemplate(id: string, dto: UpdateMessageTemplateDto): Promise<MessageTemplate> {
    const { data, error } = await this.supabase
      .from('message_templates')
      .update({
        name: dto.name.trim(),
        category: dto.category,
        description: dto.description.trim(),
        body: dto.body.trim(),
        is_active: dto.isActive,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select('*')
      .single();

    if (error) throw new Error(error.message);
    return this.mapRow(data);
  }

  async deleteTemplate(id: string): Promise<void> {
    const { error } = await this.supabase
      .from('message_templates')
      .delete()
      .eq('id', id)
      .eq('is_system', false);

    if (error) throw new Error(error.message);
  }

  private mapRow(row: Record<string, unknown>): MessageTemplate {
    return {
      id: row['id'] as string,
      templateKey: (row['template_key'] as SystemMessageTemplateKey | null) ?? null,
      name: (row['name'] as string) ?? '',
      category: ((row['category'] as string) ?? 'whatsapp') as MessageTemplateCategory,
      description: (row['description'] as string) ?? '',
      body: (row['body'] as string) ?? '',
      isSystem: Boolean(row['is_system']),
      isActive: row['is_active'] === undefined ? true : Boolean(row['is_active']),
      sortOrder: Number(row['sort_order'] ?? 0),
      updatedAt: (row['updated_at'] as string) ?? new Date().toISOString(),
    };
  }
}
