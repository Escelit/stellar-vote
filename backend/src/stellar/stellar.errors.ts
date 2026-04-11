import {
  UnprocessableEntityException,
  BadGatewayException,
} from "@nestjs/common";

export class StellarSimulationError extends UnprocessableEntityException {
  constructor(detail: string) {
    super(`Soroban simulation failed: ${detail}`);
  }
}

export class StellarSubmissionError extends BadGatewayException {
  constructor(detail: string) {
    super(`Stellar network submission failed: ${detail}`);
  }
}
