import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getInfo() {
    return { service: 'user_requests', status: 'scaffold' };
  }
}
