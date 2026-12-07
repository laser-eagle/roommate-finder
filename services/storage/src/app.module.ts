import { Module } from '@nestjs/common';
import { Coordinator } from './coordinator.js';
import { StorageController } from './controller.js';
import { PanelController } from './panel.controller.js';
@Module({ controllers: [StorageController, PanelController], providers: [Coordinator] })
export class AppModule {}
