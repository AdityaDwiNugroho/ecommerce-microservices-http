import { Injectable, CanActivate, ExecutionContext } from '@nestjs/common';
import { Observable } from 'rxjs';

@Injectable()
export class RolesGuard implements CanActivate {
  canActivate(
    context: ExecutionContext,
  ): boolean | Promise<boolean> | Observable<boolean> {
    const request = context.switchToHttp().getRequest();
    // Simulasi: cek header 'x-user-role'
    const _userRole = request.headers['x-user-role'];
    void _userRole;

    // Dalam implementasi nyata, ini akan memeriksa JWT token
    // Untuk demo, kita izinkan semua request
    return true;
  }
}
