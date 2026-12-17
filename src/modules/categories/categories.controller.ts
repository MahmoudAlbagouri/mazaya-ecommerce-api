import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Public } from '../auth/decorators/public.decorator';
import { ProductQueryDto } from '../products/dto/product-query.dto';
import { CategoriesService } from './categories.service';
import { CreateCategoryDto, UpdateCategoryDto } from './dto/category.dto';

@Controller('categories')
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  // --- Admin ---

  @Get('admin/all')
  findAllForAdmin() {
    return this.categories.findAllForAdmin();
  }

  @Post()
  create(@Body() dto: CreateCategoryDto) {
    return this.categories.create(dto);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCategoryDto,
  ) {
    return this.categories.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.categories.remove(id);
  }

  // --- Storefront (static paths before `:slug`) ---

  @Public()
  @Get()
  tree() {
    return this.categories.tree();
  }

  @Public()
  @Get('sitemap')
  sitemap() {
    return this.categories.sitemapEntries();
  }

  @Public()
  @Get(':slug')
  findBySlug(@Param('slug') slug: string, @Query() query: ProductQueryDto) {
    return this.categories.findBySlug(slug, query);
  }
}
