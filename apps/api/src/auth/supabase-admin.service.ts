import { Injectable, Logger, OnModuleInit, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

@Injectable()
export class SupabaseAdminService implements OnModuleInit {
  private readonly logger = new Logger(SupabaseAdminService.name);
  private readonly supabaseUrl?: string;
  private readonly serviceRoleKey?: string;
  private readonly nodeEnv?: string;

  constructor(config: ConfigService) {
    this.supabaseUrl = config.get<string>("SUPABASE_URL")?.trim().replace(/\/+$/, "");
    this.serviceRoleKey = config.get<string>("SUPABASE_SERVICE_ROLE_KEY")?.trim() || undefined;
    this.nodeEnv = config.get<string>("NODE_ENV");
  }

  onModuleInit(): void {
    if (
      this.nodeEnv !== "development" &&
      this.nodeEnv !== "test" &&
      (!this.supabaseUrl || !this.serviceRoleKey)
    ) {
      this.logger.warn(
        "SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing; account deletion will return 503.",
      );
    }
  }

  assertConfigured(): void {
    if (!this.supabaseUrl || !this.serviceRoleKey) {
      throw new ServiceUnavailableException(
        "Supabase admin credentials are not configured for account deletion.",
      );
    }
  }

  async deleteUser(supabaseAuthId: string): Promise<void> {
    this.assertConfigured();
    const supabaseUrl = this.supabaseUrl!;
    const serviceRoleKey = this.serviceRoleKey!;

    const response = await fetch(
      `${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(supabaseAuthId)}`,
      {
        method: "DELETE",
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
        },
      },
    );

    if (!response.ok && response.status !== 404) {
      throw new ServiceUnavailableException("Failed to delete Supabase Auth identity.");
    }
  }
}
