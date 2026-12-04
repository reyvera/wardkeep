import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { ResidencesController } from './residences.controller';
import { ResidencesService } from './residences.service';
@Module({ imports: [PrismaModule], controllers: [ResidencesController], providers: [ResidencesService] })
export class ResidencesModule {}
