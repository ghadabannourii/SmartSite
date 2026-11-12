import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { AuthenticatedUser, JwtPayload } from '../../common/interfaces/authenticated-user.interface.js';
import { PermissionsService } from '../permissions/permissions.service.js';
import { UsersService } from '../users/users.service.js';
import { TokenService } from './token.service.js';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    config: ConfigService,
    private readonly users: UsersService,
    private readonly permissions: PermissionsService,
    private readonly tokens: TokenService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('jwt.accessSecret'),
      issuer: config.get<string>('jwt.issuer'),
      audience: config.get<string>('jwt.audience'),
      algorithms: ['HS256'],
    });
  }

  /**
   * The access token is never trusted on its own: the user, role, live
   * permissions and session state are re-read from MongoDB on every request.
   */
  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    if (!payload?.sub || payload.type !== 'access') {
      throw new UnauthorizedException('Jeton invalide.');
    }

    const user = await this.users.findById(payload.sub);
    if (!user || user.status !== 'active' || user.deletedAt) {
      throw new UnauthorizedException('Compte inactif ou introuvable.');
    }

    if (!payload.sid || !(await this.tokens.isSessionActive(payload.sub, payload.sid))) {
      throw new UnauthorizedException('Session expirée. Veuillez vous reconnecter.');
    }

    const effective = await this.permissions.resolve(user.id, user.role);

    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      permissions: effective.permissions,
      sessionId: payload.sid,
      clientId: user.clientId?.toString(),
      employeeId: user.employeeId?.toString(),
      mustChangePassword: user.mustChangePassword,
      emailVerified: user.emailVerified,
    };
  }
}
