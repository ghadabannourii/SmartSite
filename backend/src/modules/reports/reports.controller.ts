import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Permissions } from '../../common/decorators/index.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { DashboardQueryDto, ReportQueryDto } from './dto/reports.dto.js';
import { ReportsService } from './reports.service.js';

@ApiTags('Reports & Dashboard')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('dashboard')
  @ApiOperation({
    summary: "Dashboard KPIs adapte au role de l'utilisateur connecte",
    description:
      'Retourne des KPIs differents selon le role : director => vue globale, ' +
      'site_manager => chantiers affectes, client => ses propres projets seulement.',
  })
  @Permissions('reports.read')
  dashboard(@Query() query: DashboardQueryDto, @CurrentUser() user: AuthenticatedUser) {
    return this.reports.dashboard(query, user);
  }

  @Get('project-progress')
  @ApiOperation({ summary: 'Avancement des projets sur une periode (serie temporelle mensuelle)' })
  @Permissions('reports.read')
  projectProgress(@Query() query: ReportQueryDto, @CurrentUser() user: AuthenticatedUser) {
    return this.reports.projectProgressTimeSeries(query, user);
  }

  @Get('incident-trend')
  @ApiOperation({ summary: 'Tendance des incidents par mois et gravite' })
  @Permissions('reports.read')
  incidentTrend(@Query() query: ReportQueryDto, @CurrentUser() user: AuthenticatedUser) {
    return this.reports.incidentTrend(query, user);
  }

  @Get('budget-consumption')
  @ApiOperation({ summary: 'Consommation budgetaire par projet (taux de burn)' })
  @Permissions('reports.read')
  budgetConsumption(@Query() query: ReportQueryDto, @CurrentUser() user: AuthenticatedUser) {
    return this.reports.budgetConsumption(query, user);
  }

  @Get('procurement')
  @ApiOperation({ summary: 'Achats par mois (commandes et montants)' })
  @Permissions('reports.read')
  procurement(@Query() query: ReportQueryDto, @CurrentUser() user: AuthenticatedUser) {
    return this.reports.procurementByMonth(query, user);
  }

  @Get('stock-alerts')
  @ApiOperation({ summary: 'Materiaux en alerte de stock (stock <= stock minimum)' })
  @Permissions('reports.read')
  stockAlerts(@CurrentUser() user: AuthenticatedUser) {
    return this.reports.stockAlerts(user);
  }

  @Get('project-status-distribution')
  @ApiOperation({ summary: 'Repartition des projets par statut' })
  @Permissions('reports.read')
  projectStatusDistribution(@CurrentUser() user: AuthenticatedUser) {
    return this.reports.projectStatusDistribution(user);
  }
}
