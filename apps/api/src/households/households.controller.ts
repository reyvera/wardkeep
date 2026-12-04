import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards, UseInterceptors } from '@nestjs/common';
import { z } from 'zod';

import { AuthGuard } from '../common/guards/auth.guard';
import { ScopedRequest, UserScopeInterceptor } from '../common/interceptors/user-scope.interceptor';
import { HouseholdsService } from './households.service';

const member = z.object({
  displayName: z.string().trim().min(1).max(120),
  role: z.enum(['ADULT', 'DEPENDENT']),
  contributesIncome: z.boolean().optional(),
  isFinanciallyResponsible: z.boolean().optional(),
});
const memberUpdate = member.partial().extend({ isActive: z.boolean().optional() });

@Controller('household')
@UseGuards(AuthGuard)
@UseInterceptors(UserScopeInterceptor)
export class HouseholdsController {
  constructor(private readonly households: HouseholdsService) {}
  @Get() get(@Req() req: ScopedRequest) { return this.households.get(req.userId!); }
  @Patch() update(@Req() req: ScopedRequest, @Body() body: unknown) {
    const parsed = z.object({ displayName: z.string().trim().min(1).max(120).nullable() }).safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten().fieldErrors);
    return this.households.update(req.userId!, parsed.data.displayName);
  }
  @Post('members') add(@Req() req: ScopedRequest, @Body() body: unknown) {
    const parsed = member.safeParse(body); if (!parsed.success) throw new BadRequestException(parsed.error.flatten().fieldErrors);
    return this.households.addMember(req.userId!, parsed.data);
  }
  @Patch('members/:id') updateMember(@Req() req: ScopedRequest, @Param('id') id: string, @Body() body: unknown) {
    const parsed = memberUpdate.safeParse(body); if (!parsed.success) throw new BadRequestException(parsed.error.flatten().fieldErrors);
    return this.households.updateMember(req.userId!, id, parsed.data);
  }
  @Delete('members/:id') deactivate(@Req() req: ScopedRequest, @Param('id') id: string) { return this.households.deactivateMember(req.userId!, id); }
}
