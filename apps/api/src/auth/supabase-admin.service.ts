import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

@Injectable()
export class SupabaseAdminService {
  private readonly supabaseUrl?: string;
  private readonly serviceRoleKey?: string;

  constructor(config: ConfigService) {
    this.supabaseUrl = config.get<string>("SUPABASE_URL")?.trim().replace(/\/+$/, "");
    this.serviceRoleKey = config.get<string>("SUPABASE_SERVICE_ROLE_KEY")?.trim() || undefined;
  }

  async deleteUser(supabaseAuthId: string): Promise<void> {
    if (!this.supabaseUrl || !this.serviceRoleKey) {
      throw new ServiceUnavailableException(
        "Supabase admin credentials are not configured for account deletion.",
      );
    }

    const response = await fetch(
      `${this.supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(supabaseAuthId)}`,
      {
        method: "DELETE",
        headers: {
          apikey: this.serviceRoleKey,
          Authorization: `Bearer ${this.serviceRoleKey}`,
        },
      },
    );

    if (!response.ok && response.status !== 404) {
      throw new ServiceUnavailableException("Failed to delete Supabase Auth identity.");
    }
  }
}
