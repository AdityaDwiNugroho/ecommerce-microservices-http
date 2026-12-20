import { IsString, IsEmail, IsNotEmpty, MinLength, IsOptional, IsEnum } from 'class-validator';

export enum UserRole {
    ADMIN = 'admin',
    USER = 'user',
}

export class CreateUserDto {
    @IsString()
    @IsNotEmpty()
    readonly name: string;

    @IsEmail()
    @IsNotEmpty()
    readonly email: string;

    @IsString()
    @MinLength(8, { message: 'Password minimal 8 karakter' })
    @IsNotEmpty()
    readonly password: string;

    @IsOptional()
    @IsEnum(UserRole, { message: 'Role harus admin atau user' })
    readonly role?: UserRole;
}
