import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@mikro-orm/nestjs';
import { EntityManager } from '@mikro-orm/core';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { User } from '../entities/user.entity';
import { Session } from '../entities/session.entity';

const makeUserRepo = () => ({
  findOne: jest.fn(),
  create: jest.fn(),
});

const makeSessionRepo = () => ({
  create: jest.fn(),
});

const makeEntityManager = () => ({
  persistAndFlush: jest.fn().mockResolvedValue(undefined),
});

const makeJwtService = () => ({
  signAsync: jest.fn().mockResolvedValue('mock-token'),
});

describe('AuthService', () => {
  let service: AuthService;
  let userRepo: ReturnType<typeof makeUserRepo>;
  let sessionRepo: ReturnType<typeof makeSessionRepo>;
  let em: ReturnType<typeof makeEntityManager>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: getRepositoryToken(User), useFactory: makeUserRepo },
        { provide: getRepositoryToken(Session), useFactory: makeSessionRepo },
        { provide: EntityManager, useFactory: makeEntityManager },
        { provide: JwtService, useFactory: makeJwtService },
      ],
    }).compile();

    service = module.get(AuthService);
    userRepo = module.get(getRepositoryToken(User));
    sessionRepo = module.get(getRepositoryToken(Session));
    em = module.get(EntityManager);
  });

  describe('when registering a new user', () => {
    it('throws ConflictException when email is already taken', async () => {
      userRepo.findOne.mockResolvedValue({ id: 'existing' });

      await expect(
        service.register({ email: 'a@b.com', password: 'password1', brandId: 'brand-a' }),
      ).rejects.toThrow(ConflictException);

      expect(em.persistAndFlush).not.toHaveBeenCalled();
    });

    it('stores a bcrypt hash, never the plain password', async () => {
      userRepo.findOne.mockResolvedValue(null);
      const created = { id: 'new-id', email: 'a@b.com', brandId: 'brand-a' };
      userRepo.create.mockReturnValue(created);

      await service.register({ email: 'a@b.com', password: 'password1', brandId: 'brand-a' });

      const createCall = userRepo.create.mock.calls[0][0] as { passwordHash: string };
      expect(createCall.passwordHash).not.toBe('password1');
      expect(await bcrypt.compare('password1', createCall.passwordHash)).toBe(true);
    });

    it('returns id, email and brandId on success', async () => {
      userRepo.findOne.mockResolvedValue(null);
      const created = { id: 'uid', email: 'a@b.com', brandId: 'brand-a' };
      userRepo.create.mockReturnValue(created);

      const result = await service.register({
        email: 'a@b.com',
        password: 'password1',
        brandId: 'brand-a',
      });
      expect(result).toEqual({ id: 'uid', email: 'a@b.com', brandId: 'brand-a' });
    });
  });

  describe('when logging in with credentials', () => {
    it('throws UnauthorizedException for unknown email', async () => {
      userRepo.findOne.mockResolvedValue(null);

      await expect(
        service.login({ email: 'nobody@b.com', password: 'x' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('throws UnauthorizedException for wrong password', async () => {
      const hash = await bcrypt.hash('correct', 10);
      userRepo.findOne.mockResolvedValue({ id: '1', passwordHash: hash, brandId: 'b' });

      await expect(
        service.login({ email: 'a@b.com', password: 'wrong' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('returns accessToken on valid credentials', async () => {
      const hash = await bcrypt.hash('password1', 10);
      userRepo.findOne.mockResolvedValue({
        id: 'uid',
        email: 'a@b.com',
        brandId: 'brand-a',
        passwordHash: hash,
      });
      sessionRepo.create.mockReturnValue({ id: 'sid', jti: 'some-jti' });

      const result = await service.login({ email: 'a@b.com', password: 'password1' });

      expect(result).toEqual({ accessToken: 'mock-token' });
      expect(em.persistAndFlush).toHaveBeenCalled();
    });

    it('embeds brandId and jti in the JWT payload', async () => {
      const jwtService = { signAsync: jest.fn().mockResolvedValue('tok') };
      const mod = await Test.createTestingModule({
        providers: [
          AuthService,
          { provide: getRepositoryToken(User), useFactory: makeUserRepo },
          { provide: getRepositoryToken(Session), useFactory: makeSessionRepo },
          { provide: EntityManager, useFactory: makeEntityManager },
          { provide: JwtService, useValue: jwtService },
        ],
      }).compile();
      const svc = mod.get(AuthService);
      const ur = mod.get<ReturnType<typeof makeUserRepo>>(getRepositoryToken(User));
      const sr = mod.get<ReturnType<typeof makeSessionRepo>>(getRepositoryToken(Session));

      const hash2 = await bcrypt.hash('password1', 10);
      ur.findOne.mockResolvedValue({ id: 'uid', brandId: 'brand-a', passwordHash: hash2 });
      sr.create.mockReturnValue({ id: 'sid', jti: 'j' });

      await svc.login({ email: 'a@b.com', password: 'password1' });

      const payload = jwtService.signAsync.mock.calls[0][0] as Record<string, unknown>;
      expect(payload.sub).toBe('uid');
      expect(payload.brandId).toBe('brand-a');
      expect(typeof payload.jti).toBe('string');
    });
  });
});

