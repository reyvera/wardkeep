import { BadRequestException, Body, Controller, Param, Put, Req, UseGuards, UseInterceptors } from '@nestjs/common';
import { z } from 'zod';
import { AuthGuard } from '../common/guards/auth.guard';
import { ScopedRequest, UserScopeInterceptor } from '../common/interceptors/user-scope.interceptor';
import { HouseholdRecordRelationshipsService } from './household-record-relationships.service';
const body = z.object({ scope: z.enum(['HOUSEHOLD', 'MEMBER', 'SHARED', 'UNKNOWN']), householdMemberIds: z.array(z.string().uuid()).max(20) });
@Controller('household-record-relationships') @UseGuards(AuthGuard) @UseInterceptors(UserScopeInterceptor)
export class HouseholdRecordRelationshipsController {
  constructor(private readonly service: HouseholdRecordRelationshipsService) {}
  @Put('accounts/:id') account(@Req() req: ScopedRequest, @Param('id') id: string, @Body() value: unknown) { const parsed = body.safeParse(value); if (!parsed.success) throw new BadRequestException(parsed.error.flatten().fieldErrors); return this.service.replaceAccountOwnership(req.userId!, id, parsed.data); }
  @Put('debt-profiles/:id') debt(@Req() req: ScopedRequest, @Param('id') id: string, @Body() value: unknown) { const parsed = body.safeParse(value); if (!parsed.success) throw new BadRequestException(parsed.error.flatten().fieldErrors); return this.service.replaceDebtResponsibility(req.userId!, id, parsed.data); }
  @Put('recurring/:id') recurring(@Req() req: ScopedRequest, @Param('id') id: string, @Body() value: unknown) { const parsed = body.safeParse(value); if (!parsed.success) throw new BadRequestException(parsed.error.flatten().fieldErrors); return this.service.replaceRecurringResponsibility(req.userId!, id, parsed.data); }
  @Put('obligations/:id') obligation(@Req() req: ScopedRequest, @Param('id') id: string, @Body() value: unknown) { const parsed = body.safeParse(value); if (!parsed.success) throw new BadRequestException(parsed.error.flatten().fieldErrors); return this.service.replaceObligationResponsibility(req.userId!, id, parsed.data); }
}
