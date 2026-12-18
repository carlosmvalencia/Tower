import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ServeStaticModule } from '@nestjs/serve-static';
import { join } from 'path';
import { PrismaModule } from './prisma/prisma.module';
import { StorageModule } from './storage/storage.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { CustomersModule } from './customers/customers.module';
import { ProductsModule } from './products/products.module';
import { SettingsModule } from './settings/settings.module';
import { ReceiptsModule } from './receipts/receipts.module';
import { CrossDockModule } from './crossdock/crossdock.module';
import { StockModule } from './stock/stock.module';
import { DispatchesModule } from './dispatches/dispatches.module';
import { AdjustmentsModule } from './adjustments/adjustments.module';
import { ImportModule } from './import/import.module';
import { StorageControlModule } from './storage-control/storage-control.module';
import { MaintenanceModule } from './maintenance/maintenance.module';
import { AppointmentsModule } from './appointments/appointments.module';
import { ForkliftTasksModule } from './forklift-tasks/forklift-tasks.module';
import { ReturnsModule } from './returns/returns.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { MailModule } from './mail/mail.module';
import { SandorModule } from './sandor/sandor.module';
import { PortalModule } from './portal/portal.module';
import { HealthController } from './health.controller';

const staticModules =
  // Solo servimos /uploads localmente. En producción (gcs) los archivos van por signed URL.
  (process.env.STORAGE_BACKEND ?? 'local') === 'local'
    ? [
        ServeStaticModule.forRoot({
          rootPath: join(process.env.UPLOADS_DIR ?? join(process.cwd(), 'uploads')),
          serveRoot: '/uploads',
        }),
      ]
    : [];

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ...staticModules,
    PrismaModule,
    StorageModule,
    MailModule,
    AuthModule,
    UsersModule,
    CustomersModule,
    ProductsModule,
    SettingsModule,
    ReceiptsModule,
    CrossDockModule,
    StockModule,
    DispatchesModule,
    AdjustmentsModule,
    ImportModule,
    StorageControlModule,
    MaintenanceModule,
    AppointmentsModule,
    ForkliftTasksModule,
    ReturnsModule,
    SandorModule,
    DashboardModule,
    PortalModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
