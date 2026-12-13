import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getInfo() {
    return { service: 'households', status: 'scaffold' };
  }
}
