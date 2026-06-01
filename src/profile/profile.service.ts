import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@mikro-orm/nestjs';
import { EntityRepository } from '@mikro-orm/core';
import { User } from '../entities/user.entity';

export interface UserProfile {
  id: string;
  email: string;
  brandId: string;
  createdAt: Date;
}

@Injectable()
export class ProfileService {
  constructor(
    @InjectRepository(User)
    private readonly users: EntityRepository<User>,
  ) { }

  async getProfile(userId: string): Promise<UserProfile> {
    const user = await this.users.findOne({ id: userId });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return { id: user.id, email: user.email, brandId: user.brandId, createdAt: user.createdAt };
  }
}
