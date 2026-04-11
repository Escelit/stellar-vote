import { IsInt, Min } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class CastVoteDto {
  @ApiProperty()
  @IsInt()
  @Min(0)
  electionId: number;

  @ApiProperty()
  @IsInt()
  @Min(0)
  candidateIndex: number;
}
