import { Module } from '@nestjs/common';
import { HouseholdRecordRelationshipsController } from './household-record-relationships.controller';
import { HouseholdRecordRelationshipsService } from './household-record-relationships.service';
@Module({ controllers: [HouseholdRecordRelationshipsController], providers: [HouseholdRecordRelationshipsService] }) export class HouseholdRecordRelationshipsModule {}
