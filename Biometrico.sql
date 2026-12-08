create database BiometricoBD;
USE BiometricoBD;

drop table if exists AREA;

drop table if exists BIOMETRICO;

drop table if exists CARRERA;

drop table if exists CREDENCIAL_BIOMETRICA;

drop table if exists DETALLESBIOMETRICO;

drop table if exists ESTADO_BIOMETRICO;

drop table if exists EXTENSION_FACULTAD;

drop table if exists PERSONA;

drop table if exists PUNTO_DE_ACCESO;

drop table if exists REPORTE_MENSUAL;

drop table if exists ROL;

drop table if exists SEMESTRE;

drop table if exists TIPO_BIOMETRICO;

drop table if exists USUARIO_TI;

/*==============================================================*/
/* Table: AREA                                                  */
/*==============================================================*/
create table AREA
(
   IDAREA               varchar(100) not null,
   NOMBREAREA           varchar(30),
   DESCAREA             varchar(200),
   primary key (IDAREA)
);

/*==============================================================*/
/* Table: BIOMETRICO                                            */
/*==============================================================*/
create table BIOMETRICO
(
   IDBIOMETRICO         varchar(30) not null,
   IDTBIOMETRICO        varchar(100),
   IDESTADO             int,
   primary key (IDBIOMETRICO)
);

/*==============================================================*/
/* Table: CARRERA                                               */
/*==============================================================*/
create table CARRERA
(
   IDCARRERA            varchar(100) not null,
   IDAREA               varchar(100),
   NOMBRECARRERA        varchar(30),
   DESCCARRERA          varchar(200),
   primary key (IDCARRERA)
);



/*==============================================================*/
/* Table: DETALLESBIOMETRICO                                    */
/*==============================================================*/
create table DETALLESBIOMETRICO
(
   IDDETALLE            int not null auto_increment,
   CIPERSONA            varchar(12) not null,
   IDBIOMETRICO         varchar(30),
   IDPACCESO            varchar(100),
   FECHA                datetime,
   primary key (IDDETALLE)
);

/*==============================================================*/
/* Table: ESTADO_BIOMETRICO                                     */
/*==============================================================*/
create table ESTADO_BIOMETRICO
(
   IDESTADO             int not null,
   NOMBREESTADO         varchar(30),
   DESCRIPCION          varchar(200),
   primary key (IDESTADO)
);

/*==============================================================*/
/* Table: EXTENSION_FACULTAD                                    */
/*==============================================================*/
create table EXTENSION_FACULTAD
(
   IDEXTENFACU          varchar(100) not null,
   NOMBREEXTENFACU      varchar(30),
   DESCEXTENFACU        varchar(200),
   primary key (IDEXTENFACU)
);

/*==============================================================*/
/* Table: PERSONA                                               */
/*==============================================================*/
create table PERSONA
(
   CIPERSONA            varchar(12) not null,
   IDROL                varchar(100),
   IDSEMESTRE           varchar(100),
   IDCARRERA            varchar(100),
   IDEXTENFACU          varchar(100),
   IDCREDENCIAL         varchar(50),
   NOMBREPERSONA        varchar(30),
   APELLIDOPERSONA      varchar(30),
   FECHANACIMIENTO      date,
   CORREOINSTITUCIONAL  varchar(100),
   TELEFONO             varchar(25),
   primary key (CIPERSONA)
);

/*==============================================================*/
/* Table: PUNTO_DE_ACCESO                                       */
/*==============================================================*/
create table PUNTO_DE_ACCESO
(
   IDPACCESO            varchar(100) not null,
   NOMBREPACCESO        varchar(30),
   DESCRIPCION          varchar(200),
   primary key (IDPACCESO)
);

/*==============================================================*/
/* Table: REPORTE_MENSUAL                                       */
/*==============================================================*/
create table REPORTE_MENSUAL
(
   NROREPORTE           int not null,
   CIPERSONA            varchar(12),
   FECHAREPORTE         datetime,
   TOTALACCESOS         int,
   OBSERVACIONESREPORTE varchar(200),
   NOMBREPERSONAACCESO  varchar(50),
   primary key (NROREPORTE)
);

/*==============================================================*/
/* Table: ROL                                                   */
/*==============================================================*/
create table ROL
(
   IDROL                varchar(100) not null,
   NOMBREROL            varchar(50),
   DESCROL              varchar(200),
   primary key (IDROL)
);



/*==============================================================*/
/* Table: TIPO_BIOMETRICO                                       */
/*==============================================================*/
create table TIPO_BIOMETRICO
(
   IDTBIOMETRICO        varchar(100) not null,
   NOMBRETBIOMETRICO    varchar(30),
   DESCTBIOMETRICO      varchar(200),
   primary key (IDTBIOMETRICO)
);

/*==============================================================*/
/* Table: USUARIO_TI                                            */
/*==============================================================*/
create table USUARIO_TI
(
   CIPERSONA            varchar(12) not null,
   CONTRASENA           varchar(200) not null,
   NOMBREADMIN          varchar(100),
   CARGO                varchar(50),
   ACTIVO               int,
   primary key (CIPERSONA)
);

alter table BIOMETRICO add constraint FK_RELATIONSHIP_11 foreign key (IDESTADO)
      references ESTADO_BIOMETRICO (IDESTADO) on delete restrict on update restrict;

alter table BIOMETRICO add constraint FK_RELATIONSHIP_9 foreign key (IDTBIOMETRICO)
      references TIPO_BIOMETRICO (IDTBIOMETRICO) on delete restrict on update restrict;

alter table CARRERA add constraint FK_RELATIONSHIP_12 foreign key (IDAREA)
      references AREA (IDAREA) on delete restrict on update restrict;

alter table DETALLESBIOMETRICO add constraint FK_RELATIONSHIP_10 foreign key (IDPACCESO)
      references PUNTO_DE_ACCESO (IDPACCESO) on delete restrict on update restrict;

alter table DETALLESBIOMETRICO add constraint FK_RELATIONSHIP_3 foreign key (CIPERSONA)
      references PERSONA (CIPERSONA) on delete restrict on update restrict;

alter table DETALLESBIOMETRICO add constraint FK_RELATIONSHIP_4 foreign key (IDBIOMETRICO)
      references BIOMETRICO (IDBIOMETRICO) on delete restrict on update restrict;

alter table PERSONA add constraint FK_RELATIONSHIP_1 foreign key (IDROL)
      references ROL (IDROL) on delete restrict on update restrict;

alter table PERSONA add constraint FK_RELATIONSHIP_14 foreign key (IDCREDENCIAL)
      references CREDENCIAL_BIOMETRICA (IDCREDENCIAL) on delete restrict on update restrict;

alter table PERSONA add constraint FK_RELATIONSHIP_2 foreign key (IDSEMESTRE)
      references SEMESTRE (IDSEMESTRE) on delete restrict on update restrict;

alter table PERSONA add constraint FK_RELATIONSHIP_6 foreign key (IDCARRERA)
      references CARRERA (IDCARRERA) on delete restrict on update restrict;

alter table PERSONA add constraint FK_RELATIONSHIP_7 foreign key (IDEXTENFACU)
      references EXTENSION_FACULTAD (IDEXTENFACU) on delete restrict on update restrict;

alter table REPORTE_MENSUAL add constraint FK_REPORTE foreign key (CIPERSONA)
      references PERSONA (CIPERSONA) on delete restrict on update restrict;

-- === DATOS (INSERT) ===
INSERT INTO AREA (IDAREA, NOMBREAREA, DESCAREA) VALUES ('AREA-001', 'CIENCIAS DE LA VIDA Y TECNOLOGIA', NULL);
INSERT INTO BIOMETRICO (IDBIOMETRICO, IDTBIOMETRICO, IDESTADO) VALUES ('BIO-001', 'TB-MIX', 1);
INSERT INTO BIOMETRICO (IDBIOMETRICO, IDTBIOMETRICO, IDESTADO) VALUES ('BIO-002', 'TB-MIX', 1);
INSERT INTO BIOMETRICO (IDBIOMETRICO, IDTBIOMETRICO, IDESTADO) VALUES ('BIO-003', 'TB-MIX', 1);
INSERT INTO BIOMETRICO (IDBIOMETRICO, IDTBIOMETRICO, IDESTADO) VALUES ('BIO-004', 'TB-MIX', 1);
INSERT INTO BIOMETRICO (IDBIOMETRICO, IDTBIOMETRICO, IDESTADO) VALUES ('BIO-005', 'TB-MIX', 1);
INSERT INTO BIOMETRICO (IDBIOMETRICO, IDTBIOMETRICO, IDESTADO) VALUES ('BIO-006', 'TB-MIX', 1);
INSERT INTO BIOMETRICO (IDBIOMETRICO, IDTBIOMETRICO, IDESTADO) VALUES ('BIO-007', 'TB-MIX', 1);
INSERT INTO BIOMETRICO (IDBIOMETRICO, IDTBIOMETRICO, IDESTADO) VALUES ('BIO-008', 'TB-MIX', 1);
INSERT INTO BIOMETRICO (IDBIOMETRICO, IDTBIOMETRICO, IDESTADO) VALUES ('BIO-009', 'TB-RFID', 1);
INSERT INTO BIOMETRICO (IDBIOMETRICO, IDTBIOMETRICO, IDESTADO) VALUES ('BIO-010', 'TB-HUE', 1);
INSERT INTO BIOMETRICO (IDBIOMETRICO, IDTBIOMETRICO, IDESTADO) VALUES ('BIO-011', 'TB-HUE', 1);
INSERT INTO CARRERA (IDCARRERA, IDAREA, NOMBRECARRERA, DESCCARRERA) VALUES ('CARR-001', 'AREA-001', 'TECNOLOGIAS DE LA INFORMACION', NULL);
INSERT INTO DETALLESBIOMETRICO (IDDETALLE, CIPERSONA, IDBIOMETRICO, IDPACCESO, FECHA) VALUES (1, '1317142410', 'BIO-001', 'PU-PRIN-001', '2026-12-08 01:11:49');
INSERT INTO DETALLESBIOMETRICO (IDDETALLE, CIPERSONA, IDBIOMETRICO, IDPACCESO, FECHA) VALUES (2, '1350610836', 'BIO-001', 'PU-PRIN-001', '2026-12-08 01:10:31');
INSERT INTO DETALLESBIOMETRICO (IDDETALLE, CIPERSONA, IDBIOMETRICO, IDPACCESO, FECHA) VALUES (3, '1315794600', 'BIO-001', 'PU-PRIN-001', '2026-12-08 01:11:06');
INSERT INTO DETALLESBIOMETRICO (IDDETALLE, CIPERSONA, IDBIOMETRICO, IDPACCESO, FECHA) VALUES (4, '1315794600', 'BIO-001', 'PU-PRIN-001', '2026-12-08 01:16:25');
INSERT INTO DETALLESBIOMETRICO (IDDETALLE, CIPERSONA, IDBIOMETRICO, IDPACCESO, FECHA) VALUES (5, '1350610836', 'BIO-001', 'PU-PRIN-001', '2026-12-08 01:16:32');
INSERT INTO DETALLESBIOMETRICO (IDDETALLE, CIPERSONA, IDBIOMETRICO, IDPACCESO, FECHA) VALUES (6, '1316963196', 'BIO-001', 'PU-PRIN-001', '2026-12-08 01:20:03');
INSERT INTO DETALLESBIOMETRICO (IDDETALLE, CIPERSONA, IDBIOMETRICO, IDPACCESO, FECHA) VALUES (7, '1315794600', 'BIO-001', 'PU-PRIN-001', '2026-12-08 01:21:22');
INSERT INTO DETALLESBIOMETRICO (IDDETALLE, CIPERSONA, IDBIOMETRICO, IDPACCESO, FECHA) VALUES (8, '1315794600', 'BIO-001', 'PU-PRIN-001', '2026-12-07 20:21:51');
INSERT INTO DETALLESBIOMETRICO (IDDETALLE, CIPERSONA, IDBIOMETRICO, IDPACCESO, FECHA) VALUES (9, '1315794600', 'BIO-001', 'PU-PRIN-001', '2026-12-07 20:23:49');
INSERT INTO DETALLESBIOMETRICO (IDDETALLE, CIPERSONA, IDBIOMETRICO, IDPACCESO, FECHA) VALUES (10, '1350610836', 'BIO-001', 'PU-PRIN-001', '2026-12-07 20:24:01');
INSERT INTO DETALLESBIOMETRICO (IDDETALLE, CIPERSONA, IDBIOMETRICO, IDPACCESO, FECHA) VALUES (11, '1315794600', 'BIO-001', 'PU-PRIN-001', '2026-12-07 20:25:57');
INSERT INTO DETALLESBIOMETRICO (IDDETALLE, CIPERSONA, IDBIOMETRICO, IDPACCESO, FECHA) VALUES (12, '1317142410', 'BIO-001', 'PU-PRIN-001', '2026-12-07 20:26:12');
INSERT INTO DETALLESBIOMETRICO (IDDETALLE, CIPERSONA, IDBIOMETRICO, IDPACCESO, FECHA) VALUES (13, '1315794600', 'BIO-001', 'PU-PRIN-001', '2026-12-08 18:36:47');
INSERT INTO DETALLESBIOMETRICO (IDDETALLE, CIPERSONA, IDBIOMETRICO, IDPACCESO, FECHA) VALUES (14, '1315794600', 'BIO-001', 'PU-PRIN-001', '2026-12-08 18:36:55');
INSERT INTO ESTADO_BIOMETRICO (IDESTADO, NOMBREESTADO, DESCRIPCION) VALUES (1, 'Activo', 'Dispositivo operativo y conectado en línea');
INSERT INTO ESTADO_BIOMETRICO (IDESTADO, NOMBREESTADO, DESCRIPCION) VALUES (2, 'Mantenimiento', 'Equipo en revisión técnica o calibración');
INSERT INTO ESTADO_BIOMETRICO (IDESTADO, NOMBREESTADO, DESCRIPCION) VALUES (3, 'Inactivo', 'Equipo fuera de servicio temporalmente');
INSERT INTO EXTENSION_FACULTAD (IDEXTENFACU, NOMBREEXTENFACU, DESCEXTENFACU) VALUES ('EXTEN-OO1', 'EXTENSION CHONE', NULL);
INSERT INTO EXTENSION_FACULTAD (IDEXTENFACU, NOMBREEXTENFACU, DESCEXTENFACU) VALUES ('FACUL-001', 'SEDE MATRIZ MANTA', NULL);
INSERT INTO PERSONA (CIPERSONA, IDROL, IDSEMESTRE, IDCARRERA, IDEXTENFACU, IDCREDENCIAL, NOMBREPERSONA, APELLIDOPERSONA, FECHANACIMIENTO, CORREOINSTITUCIONAL, TELEFONO) VALUES ('1315794600', 'EST-001', NULL, 'CARR-001', 'EXTEN-OO1', NULL, 'STEVEN FAURICIO', 'MENDOZA VERDUGA', '2006-12-01', 'e1315794600@live.uleam.edu.ec', '0985710159');
INSERT INTO PERSONA (CIPERSONA, IDROL, IDSEMESTRE, IDCARRERA, IDEXTENFACU, IDCREDENCIAL, NOMBREPERSONA, APELLIDOPERSONA, FECHANACIMIENTO, CORREOINSTITUCIONAL, TELEFONO) VALUES ('1350610836', 'EST-001', NULL, 'CARR-001', 'EXTEN-OO1', NULL, 'NOHELIA CAYETANA', 'MOREIRA MONCAYO', '2007-08-07', 'e1350610836@live.uleam.edu.ec', '0993410483');
INSERT INTO PERSONA (CIPERSONA, IDROL, IDSEMESTRE, IDCARRERA, IDEXTENFACU, IDCREDENCIAL, NOMBREPERSONA, APELLIDOPERSONA, FECHANACIMIENTO, CORREOINSTITUCIONAL, TELEFONO) VALUES ('1317142410', 'EST-001', NULL, 'CARR-001', 'EXTEN-OO1', NULL, 'JOSE LUIS', 'BASURTO BRAVO', '2007-10-01', '1317142410@live.uleam.edu.ec', '0962971010');
INSERT INTO PERSONA (CIPERSONA, IDROL, IDSEMESTRE, IDCARRERA, IDEXTENFACU, IDCREDENCIAL, NOMBREPERSONA, APELLIDOPERSONA, FECHANACIMIENTO, CORREOINSTITUCIONAL, TELEFONO) VALUES ('1316963196', 'EST-001', NULL, 'CARR-001', 'EXTEN-OO1', NULL, 'DARWIN JAREN', 'NIEVE CEDENO', '2005-11-22', '1316963196@live.uleam.edu.ec', '0967484510');
INSERT INTO PUNTO_DE_ACCESO (IDPACCESO, NOMBREPACCESO, DESCRIPCION) VALUES ('PU-PRIN-001', 'PRINCIPAL 01', 'PUERTA DE ENTRADA PRINCIPAL');
INSERT INTO PUNTO_DE_ACCESO (IDPACCESO, NOMBREPACCESO, DESCRIPCION) VALUES ('PU-PRIN-002', 'PRINCIPAL 02', 'PUERTA DE ENTRADA PRINCIPAL');
INSERT INTO PUNTO_DE_ACCESO (IDPACCESO, NOMBREPACCESO, DESCRIPCION) VALUES ('PU-PRIN-003', 'PRINCIPAL 03', 'PUERTA DE ENTRADA PRINCIPAL');
INSERT INTO PUNTO_DE_ACCESO (IDPACCESO, NOMBREPACCESO, DESCRIPCION) VALUES ('PU-PRIN-004', 'PRINCIPAL 04', 'PUERTA DE ENTRADA PRINCIPAL');
INSERT INTO PUNTO_DE_ACCESO (IDPACCESO, NOMBREPACCESO, DESCRIPCION) VALUES ('PU-PRIN-005', 'PRINCIPAL 05', 'PUERTA DE SALIDA PRINCIPAL');
INSERT INTO PUNTO_DE_ACCESO (IDPACCESO, NOMBREPACCESO, DESCRIPCION) VALUES ('PU-PRIN-006', 'PRINCIPAL 06', 'PUERTA DE SALIDA PRINCIPAL');
INSERT INTO PUNTO_DE_ACCESO (IDPACCESO, NOMBREPACCESO, DESCRIPCION) VALUES ('PU-PRIN-007', 'PRINCIPAL 07', 'PUERTA DE SALIDA PRINCIPAL');
INSERT INTO PUNTO_DE_ACCESO (IDPACCESO, NOMBREPACCESO, DESCRIPCION) VALUES ('PU-PRIN-008', 'PRINCIPAL 08', 'PUERTA DE SALIDA PRINCIPAL');
INSERT INTO PUNTO_DE_ACCESO (IDPACCESO, NOMBREPACCESO, DESCRIPCION) VALUES ('PU-PRIN-009', 'PRINCIPAL 09', 'PUERTA DE ENTRADA/SALIDA PRINCIPAL');
INSERT INTO ROL (IDROL, NOMBREROL, DESCROL) VALUES ('ADM-001', 'ADMINISTATIVO', NULL);
INSERT INTO ROL (IDROL, NOMBREROL, DESCROL) VALUES ('GUAR-001', 'GUARDIA', NULL);
INSERT INTO ROL (IDROL, NOMBREROL, DESCROL) VALUES ('DOCEN-001', 'DOCENTE', NULL);
INSERT INTO ROL (IDROL, NOMBREROL, DESCROL) VALUES ('EST-001', 'ESTUDIANTE', NULL);
INSERT INTO TIPO_BIOMETRICO (IDTBIOMETRICO, NOMBRETBIOMETRICO, DESCTBIOMETRICO) VALUES ('TB-HUE', 'Huella Dactilar', 'Lector óptico/capacitivo de huella digital');
INSERT INTO TIPO_BIOMETRICO (IDTBIOMETRICO, NOMBRETBIOMETRICO, DESCTBIOMETRICO) VALUES ('TB-IRI', 'Escáner de Iris', 'Sensor biométrico de alta seguridad por iris');
INSERT INTO TIPO_BIOMETRICO (IDTBIOMETRICO, NOMBRETBIOMETRICO, DESCTBIOMETRICO) VALUES ('TB-MIX', 'Multimodal', 'Huella + Facial + Tarjeta RFID institucional');
INSERT INTO TIPO_BIOMETRICO (IDTBIOMETRICO, NOMBRETBIOMETRICO, DESCTBIOMETRICO) VALUES ('TB-RFID', 'TARJETA RFID', 'TARJETA RFID');
INSERT INTO USUARIO_TI (CIPERSONA, CONTRASENA, NOMBREADMIN, CARGO, ACTIVO) VALUES ('e1315794600', 'admin', 'FAURICIO', 'Administrador de Sistemas', 1);
