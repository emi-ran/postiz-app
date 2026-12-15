import { Global, Module } from '@nestjs/common';
import { VideoManager } from '@gitroom/nestjs-libraries/videos/video.manager';

@Global()
@Module({
  providers: [VideoManager],
  get exports() {
    return this.providers;
  },
})
export class VideoModule {}
