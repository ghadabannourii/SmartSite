import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { DatabaseService } from './database.service.js';

@Global()
@Module({
  imports: [
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const uri = config.getOrThrow<string>('database.uri');
        const dbName = config.get<string | undefined>('database.dbName');
        const isProduction = config.get<boolean>('app.isProduction') ?? false;
        return {
          uri,
          ...(dbName ? { dbName } : {}),
          autoIndex: !isProduction,
          autoCreate: true,
          serverSelectionTimeoutMS: 10_000,
          connectTimeoutMS: 10_000,
          maxPoolSize: 20,
          retryAttempts: 5,
          retryDelay: 1_500,
        };
      },
    }),
  ],
  providers: [DatabaseService],
  exports: [DatabaseService, MongooseModule],
})
export class DatabaseModule {}
