import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IdentityModule } from '@identity';
import { ProjectsModule } from '@projects';
import { ClientsController } from './clients.controller';
import { DesignersController } from './designers.controller';
import { ClientEntity } from './entities/client.entity';
import { DesignerEntity } from './entities/designer.entity';
import { PeopleController } from './people.controller';
import { ClientsService } from './services/clients.service';
import { DesignersService } from './services/designers.service';
import { PeopleService } from './services/people.service';
import { StaffService } from './services/staff.service';
import { StaffController } from './staff.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([ClientEntity, DesignerEntity]),
    IdentityModule,
    ProjectsModule,
  ],
  controllers: [
    ClientsController,
    StaffController,
    PeopleController,
    DesignersController,
  ],
  providers: [ClientsService, StaffService, PeopleService, DesignersService],
  exports: [TypeOrmModule],
})
export class RegistersModule {}
