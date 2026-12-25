import { BadRequestException, Injectable, PipeTransform } from "@nestjs/common";
import type { ZodType } from "zod";

@Injectable()
export class ZodValidationPipe implements PipeTransform {
  constructor(
    private readonly schema: ZodType,
    private readonly allowEmptyObject = false,
  ) {}

  transform(value: unknown): unknown {
    const input = value === undefined && this.allowEmptyObject ? {} : value;
    if (input === null || typeof input !== "object" || Array.isArray(input)) {
      throw new BadRequestException({
        statusCode: 400,
        message: "Validation failed",
        errors: [{ path: "", message: "Request body must be a JSON object" }],
      });
    }

    const result = this.schema.safeParse(input);
    if (!result.success) {
      throw new BadRequestException({
        statusCode: 400,
        message: "Validation failed",
        errors: result.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      });
    }
    return result.data;
  }
}
