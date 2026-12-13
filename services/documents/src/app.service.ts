import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getInfo() {
    return { service: 'documents', status: 'scaffold' };
  }
}
