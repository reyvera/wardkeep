import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards, UseInterceptors } from '@nestjs/common';
import { z } from 'zod';
import { AuthGuard } from '../common/guards/auth.guard';
import { ScopedRequest, UserScopeInterceptor } from '../common/interceptors/user-scope.interceptor';
import { ResidencesService } from './residences.service';
const schema = z.object({ label: z.string().trim().min(1).max(120), type: z.enum(['HOUSE','CONDO','TOWNHOME','MOBILE_HOME','OTHER']), tenure: z.enum(['OWNED','RENTED','OTHER']), isPrimaryResidence: z.boolean().optional(), householdOwnershipScope: z.enum(['HOUSEHOLD','MEMBER','SHARED','UNKNOWN']).optional(), householdMemberIds: z.array(z.string().uuid()).max(20).optional(), homeAssetIds: z.array(z.string().uuid()).max(100).optional(), realEstateProfileId: z.string().uuid().nullable().optional(), insurancePolicyId: z.string().uuid().nullable().optional(), isActive: z.boolean().optional() });
@Controller('properties') @UseGuards(AuthGuard) @UseInterceptors(UserScopeInterceptor)
export class ResidencesController { constructor(private readonly residences: ResidencesService) {}
  @Get() list(@Req() req: ScopedRequest) { return this.residences.list(req.userId!); }
  @Get(':id') get(@Req() req: ScopedRequest, @Param('id') id: string) { return this.residences.get(req.userId!, id); }
  @Post() create(@Req() req: ScopedRequest, @Body() body: unknown) { const parsed = schema.safeParse(body); if (!parsed.success) throw new BadRequestException(parsed.error.flatten().fieldErrors); return this.residences.create(req.userId!, parsed.data); }
  @Patch(':id') update(@Req() req: ScopedRequest, @Param('id') id: string, @Body() body: unknown) { const parsed = schema.partial().safeParse(body); if (!parsed.success) throw new BadRequestException(parsed.error.flatten().fieldErrors); return this.residences.update(req.userId!, id, parsed.data); }
  @Delete(':id') remove(@Req() req: ScopedRequest, @Param('id') id: string) { return this.residences.remove(req.userId!, id); }
}
