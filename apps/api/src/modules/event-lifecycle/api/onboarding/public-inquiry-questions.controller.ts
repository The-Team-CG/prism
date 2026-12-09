import { Controller, Param } from '@nestjs/common';
import { Endpoint, PublicRateLimit, RouteBody, zodBody } from '@prism/kernel/shared';
import { inquiryAccessTokenSchema, inquiryInfoRequestRoutes as routes, type AnswerInquiryQuestionsInput } from '@prism/types';
import { InquiryInfoRequestsService } from '../../application/onboarding/inquiry-info-requests.service';

@Controller()
export class PublicInquiryQuestionsController {
  constructor(private readonly requests: InquiryInfoRequestsService) {}

  @Endpoint(routes.questions)
  @PublicRateLimit('inquiryDraft')
  questions(@Param('token', zodBody(inquiryAccessTokenSchema)) token: string) {
    return this.requests.questions(token);
  }

  @Endpoint(routes.answer)
  @PublicRateLimit('publicSubmission')
  answer(@Param('token', zodBody(inquiryAccessTokenSchema)) token: string, @RouteBody(routes.answer) input: Required<AnswerInquiryQuestionsInput>) {
    return this.requests.answer(token, input);
  }
}
