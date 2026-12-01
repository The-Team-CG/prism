import { Module } from '@nestjs/common';
import { DatabaseModule } from '@prism/kernel/database';
import { CONFORME_COMMERCIAL_SOURCE } from './contracts/conforme-commercial-source.port';
import { ConformeCommercialSourceService } from './application/quotes/conforme-commercial-source.service';

/** Narrow Commercial capability the conforme reads: the approved package and PMCM's payment details. */
@Module({
  imports: [DatabaseModule],
  providers: [ConformeCommercialSourceService, { provide: CONFORME_COMMERCIAL_SOURCE, useExisting: ConformeCommercialSourceService }],
  exports: [CONFORME_COMMERCIAL_SOURCE],
})
export class ConformeCommercialSourceModule {}
