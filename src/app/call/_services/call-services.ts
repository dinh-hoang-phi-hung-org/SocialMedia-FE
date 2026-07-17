import { httpClient } from "@/shared/utils/api";
import { RequestBuilder, IRequestBuilder } from "@/shared/utils/api/request-builder";
import { LiveKitTokenRequest, LiveKitTokenResponse } from "@/shared/types/common-type/call-type";
import { PostResponse } from "@/shared/types/common-type/api-type";

interface ICallService {
  createLiveKitToken(data: LiveKitTokenRequest): Promise<PostResponse<LiveKitTokenResponse>>;
}

class CallService implements ICallService {
  private static instance: CallService;

  private constructor(private readonly requestBuilder: IRequestBuilder) {}

  public static getInstance(requestBuilder: IRequestBuilder): CallService {
    if (!CallService.instance) {
      CallService.instance = new CallService(requestBuilder);
    }
    return CallService.instance;
  }

  async createLiveKitToken(data: LiveKitTokenRequest): Promise<PostResponse<LiveKitTokenResponse>> {
    return httpClient.post<LiveKitTokenResponse, LiveKitTokenRequest>({
      url: this.requestBuilder.setResourcePath("call").buildUrl("livekit-token"),
      body: data,
    });
  }
}

const requestBuilder = new RequestBuilder();
requestBuilder.setResourcePath("call");

export const callService = CallService.getInstance(requestBuilder);
