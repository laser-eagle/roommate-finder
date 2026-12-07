import {
  BadRequestException, Body, Controller, Headers, HttpCode, Inject, Module, Post, UnauthorizedException,
} from '@nestjs/common';
import { authorizationSubject, createContextVerifier } from '@roommate/service-runtime/request-context';
import { checkAccess, parseDecision } from './decisions.js';

import { GraphReader } from './graph-reader.js';

export const DECIDE = Symbol('authorization decision');

/** Accepts internal decision requests from the service that owns the protected operation. */
@Controller('internal/authorization')
export class DecisionsController {
  private readonly verify = createContextVerifier('authorization');

  constructor(@Inject(DECIDE) private readonly evaluate: typeof checkAccess) {}

  /**
   * Verifies the signed delegation before evaluating the operation against the original recipient's policy.
   * @openapi
   * /internal/authorization/decisions:
   *   post:
   *     operationId: checkAccess
   *     summary: Decide whether the original caller can perform an operation
   *     description: Authorization evaluates the resource, action, and target against the policy of the service that received the original request. The allowed flag tells that service whether to proceed.
   *     security:
   *       - signedDelegation: []
   *     x-codeSamples:
   *       - lang: Shell
   *         label: cURL (sh)
   *         source: |-
   *           curl --include --request POST \
   *             "$AUTHORIZATION_URL/internal/authorization/decisions" \
   *             --header "Authorization: Bearer $DELEGATION_JWT" \
   *             --header 'Content-Type: application/json' \
   *             --data '{"resource":"PersonalProfile","action":"updateName","target":{"uuid":"00000000-0000-4000-8000-000000000001"}}'
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/DecisionRequest'
   *           example:
   *             resource: PersonalProfile
   *             action: updateName
   *             target:
   *               uuid: '00000000-0000-4000-8000-000000000001'
   *     responses:
   *       '200':
   *         description: Only an explicit allow permits the receiving service to proceed.
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               required: [allowed]
   *               properties:
   *                 allowed:
   *                   type: boolean
   *             examples:
   *               allow:
   *                 value: { allowed: true }
   *               deny:
   *                 value: { allowed: false }
   *       '400':
   *         description: The request body does not match the decision schema.
   *         content:
   *           application/json:
   *             example: { statusCode: 400, error: Bad Request, message: Invalid authorization decision request. }
   *       '401':
   *         description: The caller did not supply a valid signed delegation to Authorization.
   *         content:
   *           application/json:
   *             example: { statusCode: 401, error: Unauthorized, message: A signed delegation to Authorization is required. }
   *       '503':
   *         description: Authorization could not read a required relationship from Neo4j.
   *         content:
   *           application/json:
   *             example: { statusCode: 503, error: Service Unavailable, message: Authorization graph unavailable. }
   */
  @Post('decisions')
  @HttpCode(200)
  async decide(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    let subject;
    try { subject = authorizationSubject(await this.verify(header)); }
    catch { throw new UnauthorizedException('A signed delegation to Authorization is required.'); }
    const request = parseDecision(body);
    if (!request) throw new BadRequestException('Invalid authorization decision request.');
    return { allowed: await this.evaluate(subject, request) };
  }
}

@Module({ controllers: [DecisionsController], providers: [
  GraphReader,
  { provide: DECIDE, inject: [GraphReader], useFactory: (graph: GraphReader) =>
    (subject: Parameters<typeof checkAccess>[0], request: Parameters<typeof checkAccess>[1]) =>
      checkAccess(subject, request, graph.hasRelationship) },
] })
export class AppModule {}
