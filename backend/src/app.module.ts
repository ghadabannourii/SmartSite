import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard.js';
import { PermissionsGuard } from './common/guards/permissions.guard.js';
import { RolesGuard } from './common/guards/roles.guard.js';
import { ResponseInterceptor } from './common/interceptors/response.interceptor.js';
import { SecurityModule } from './common/security/security.module.js';
import { configuration, validateEnvironment } from './config/configuration.js';
import { DatabaseModule } from './database/database.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { ClientsModule } from './modules/clients/clients.module.js';
import { DeliveriesModule } from './modules/deliveries/deliveries.module.js';
import { FilesModule } from './modules/files/files.module.js';
import { EmployeesModule } from './modules/employees/employees.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { IncidentsModule } from './modules/incidents/incidents.module.js';
import { InventoryModule } from './modules/inventory/inventory.module.js';
import { MailModule } from './modules/mail/mail.service.js';
import { MaterialRequestsModule } from './modules/material-requests/material-requests.module.js';
import { MaterialsModule } from './modules/materials/materials.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { PermissionsModule } from './modules/permissions/permissions.module.js';
import { ProgressModule } from './modules/progress/progress.module.js';
import { ProjectsModule } from './modules/projects/projects.module.js';
import { PurchaseOrdersModule } from './modules/purchase-orders/purchase-orders.module.js';
import { ReportsModule } from './modules/reports/reports.module.js';
import { RolesModule } from './modules/roles/roles.module.js';
import { SettingsModule } from './modules/settings/settings.module.js';
import { StockMovementsModule } from './modules/stock-movements/stock-movements.module.js';
import { SuppliersModule } from './modules/suppliers/suppliers.module.js';
import { TasksModule } from './modules/tasks/tasks.module.js';
import { TeamsModule } from './modules/teams/teams.module.js';
import { UsersModule } from './modules/users/users.module.js';
import { WarehousesModule } from './modules/warehouses/warehouses.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      load: [configuration],
      validate: validateEnvironment,
      envFilePath: ['.env.local', '.env'],
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        {
          name: 'default',
          ttl: (config.get<number>('throttle.ttlSeconds') ?? 60) * 1000,
          limit: config.get<number>('throttle.limit') ?? 120,
        },
      ],
    }),
    // ─── Infrastructure ─────────────────────────────────────────────────
    MailModule,
    SecurityModule,
    DatabaseModule,
    // ─── Cross-cutting ───────────────────────────────────────────────────
    AuditModule,
    RolesModule,
    PermissionsModule,
    // ─── Identity & Access ───────────────────────────────────────────────
    UsersModule,
    AuthModule,
    // ─── Settings & Health ───────────────────────────────────────────────
    SettingsModule,
    HealthModule,
    // ─── Management ──────────────────────────────────────────────────────
    ProjectsModule,
    ClientsModule,
    EmployeesModule,
    TeamsModule,
    SuppliersModule,
    // ─── Materials & Stock ───────────────────────────────────────────────
    MaterialsModule,
    InventoryModule,          // must come before StockMovementsModule
    WarehousesModule,
    StockMovementsModule,
    MaterialRequestsModule,
    // ─── Procurement ─────────────────────────────────────────────────────
    PurchaseOrdersModule,
    DeliveriesModule,
    // ─── Operations ──────────────────────────────────────────────────────
    TasksModule,
    ProgressModule,
    IncidentsModule,
    // ─── Communication & Analytics ───────────────────────────────────────
    NotificationsModule,
    ReportsModule,
    FilesModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
