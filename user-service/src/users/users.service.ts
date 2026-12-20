import { Injectable, Logger, NotFoundException, ConflictException } from '@nestjs/common';
import { CreateUserDto, UserRole } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserResponseDto } from './dto/user-response.dto';
import { plainToInstance } from 'class-transformer';

export interface User {
  id: number;
  name: string;
  email: string;
  password: string;
  role: string;
  createdAt: Date;
}

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);
  private users: User[] = [
    {
      id: 1,
      name: 'Administrator',
      email: 'admin@example.com',
      password: 'hashed_password',
      role: UserRole.ADMIN,
      createdAt: new Date(),
    },
  ];
  private nextId = 2;

  async findAll(): Promise<UserResponseDto[]> {
    this.logger.log(`Mengambil seluruh data user (total: ${this.users.length})`);
    return this.users.map(user =>
      plainToInstance(UserResponseDto, user, { excludeExtraneousValues: true })
    );
  }

  async findOne(id: number): Promise<UserResponseDto> {
    this.logger.log(`Mencari user dengan ID: ${id}`);
    const user = this.users.find(u => u.id === id);
    if (!user) {
      this.logger.warn(`User dengan ID ${id} tidak ditemukan`);
      throw new NotFoundException(`User dengan ID ${id} tidak ditemukan`);
    }
    return plainToInstance(UserResponseDto, user, { excludeExtraneousValues: true });
  }

  async findByEmail(email: string): Promise<User | undefined> {
    return this.users.find(u => u.email === email);
  }

  async create(createUserDto: CreateUserDto): Promise<UserResponseDto> {
    const existing = this.users.find(u => u.email === createUserDto.email);
    if (existing) {
      throw new ConflictException('Email sudah terdaftar');
    }

    const user: User = {
      id: this.nextId++,
      name: createUserDto.name,
      email: createUserDto.email,
      password: createUserDto.password, // Simulasi, seharusnya di-hash
      role: createUserDto.role || UserRole.USER,
      createdAt: new Date(),
    };

    this.users.push(user);
    return plainToInstance(UserResponseDto, user, { excludeExtraneousValues: true });
  }

  async update(id: number, updateUserDto: UpdateUserDto): Promise<UserResponseDto> {
    const userIndex = this.users.findIndex(u => u.id === id);
    if (userIndex === -1) {
      throw new NotFoundException(`User dengan ID ${id} tidak ditemukan`);
    }

    this.users[userIndex] = {
      ...this.users[userIndex],
      ...updateUserDto,
    };

    return plainToInstance(UserResponseDto, this.users[userIndex], {
      excludeExtraneousValues: true
    });
  }

  async remove(id: number): Promise<void> {
    const userIndex = this.users.findIndex(u => u.id === id);
    if (userIndex === -1) {
      throw new NotFoundException(`User dengan ID ${id} tidak ditemukan`);
    }
    this.users.splice(userIndex, 1);
  }
}

