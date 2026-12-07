import { Injectable } from '@nestjs/common';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { Code, ConnectError } from '@connectrpc/connect';

// OWASP scrypt baseline: N=2^17, r=8, p=1. Two jobs cap working memory per process.
const cost={N:131072,r:8,p:1,maxmem:192*1024*1024};
const prefix='$scrypt$131072$8$1$';
@Injectable()
export class PasswordHasher {
  private active=0;

  private async derive(password:string,salt:Buffer):Promise<Buffer> {
    if (this.active>=2) throw new ConnectError('Credential service busy; retry later.',Code.ResourceExhausted);
    this.active++;
    try {
      return await new Promise<Buffer>((resolve,reject)=>{
        scrypt(password,salt,64,cost,(error,key)=>error?reject(error):resolve(key));
      });
    } finally {this.active--;}
  }

  async hash(password:string):Promise<string> {
    const salt=randomBytes(16);
    const key=await this.derive(password,salt);
    try {return `${prefix}${salt.toString('hex')}$${key.toString('hex')}`;}
    finally {key.fill(0);}
  }

  async matches(password:string,encoded:string):Promise<boolean> {
    if (!encoded.startsWith(prefix)) return false;
    const parts=encoded.slice(prefix.length).split('$');
    if (parts.length!==2 || !/^[0-9a-f]{32}$/.test(parts[0]!) || !/^[0-9a-f]{128}$/.test(parts[1]!)) return false;
    const key=await this.derive(password,Buffer.from(parts[0]!,'hex'));
    try {return timingSafeEqual(key,Buffer.from(parts[1]!,'hex'));}
    finally {key.fill(0);}
  }
}
