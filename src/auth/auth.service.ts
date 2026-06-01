import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@mikro-orm/nestjs';
import { EntityManager, EntityRepository } from '@mikro-orm/core';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';
import { User } from '../entities/user.entity';
import { Session } from '../entities/session.entity';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

const BCRYPT_ROUNDS = 10;

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly users: EntityRepository<User>,
    @InjectRepository(Session)
    private readonly sessions: EntityRepository<Session>,
    private readonly em: EntityManager,
    private readonly jwt: JwtService,
  ) { }

  async register(dto: RegisterDto): Promise<{ id: string; email: string; brandId: string }> {
    const existing = await this.users.findOne({ email: dto.email });
    if (existing) {
      throw new ConflictException('Email already registered');
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    const user = this.users.create({ email: dto.email, passwordHash, brandId: dto.brandId });
    await this.em.persistAndFlush(user);

    return { id: user.id, email: user.email, brandId: user.brandId };
  }

  async login(dto: LoginDto): Promise<{ accessToken: string }> {
    const user = await this.users.findOne({ email: dto.email });
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const jti = uuidv4();
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 1);

    const session = this.sessions.create({ userId: user.id, jti, expiresAt });
    await this.em.persistAndFlush(session);

    const accessToken = await this.jwt.signAsync({
      sub: user.id,
      brandId: user.brandId,
      jti,
    });

    return { accessToken };
  }
}
