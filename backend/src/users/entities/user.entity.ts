import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from "typeorm";

@Entity("users")
export class User {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ unique: true, length: 64 })
  username: string;

  @Column({ length: 255 })
  passwordHash: string;

  @Column({ length: 64 })
  publicKey: string;

  @Column({ type: "text" })
  encryptedPrivateKey: string;

  @CreateDateColumn()
  createdAt: Date;
}
