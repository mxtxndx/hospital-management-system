import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from "@nestjs/common";
import { mergeMap, catchError, from, map, throwError } from "rxjs";
import { AuditService } from "./audit.service";

@Injectable()
export class Outcomes implements NestInterceptor {
  constructor(private audit: AuditService) {}
  intercept(context: ExecutionContext, next: CallHandler) {
    const req = context.switchToHttp().getRequest();
    const action = context.getClass().name + "." + context.getHandler().name;
    const record = async (outcome: string, value?: any) => {
      const actor =
        req.user?.id ||
        (action === "AuthController.login" ? value?.user?.id : null);
      if (!actor) return;
      const target =
        req.params.id ||
        req.params.patientId ||
        value?.id ||
        context.getClass().name;
      try {
        await this.audit.log(actor, outcome + " " + action, target);
      } catch {
        // A committed payment must not appear retryable when secondary logging fails.
        Logger.error("Audit outcome unavailable for " + action);
      }
    };
    return next.handle().pipe(
      mergeMap((value) =>
        from(record("SUCCESS", value)).pipe(map(() => value)),
      ),
      catchError((error) =>
        from(record("FAILED")).pipe(mergeMap(() => throwError(() => error))),
      ),
    );
  }
}
