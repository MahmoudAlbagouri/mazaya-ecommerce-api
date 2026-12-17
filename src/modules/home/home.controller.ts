import { Controller, Get } from '@nestjs/common';
import { Public } from '../auth/decorators/public.decorator';
import { HomeService } from './home.service';

@Public()
@Controller('home')
export class HomeController {
  constructor(private readonly home: HomeService) {}

  @Get()
  page() {
    return this.home.page();
  }
}
