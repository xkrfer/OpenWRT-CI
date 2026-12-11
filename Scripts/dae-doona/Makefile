include $(TOPDIR)/rules.mk

PKG_NAME:=dae-doona-fork
include $(CURDIR)/versions.mk
PKG_RELEASE:=3
PKG_LICENSE:=AGPL-3.0-only
PKG_FLAGS:=nonshared

include $(INCLUDE_DIR)/package.mk

define Package/dae
  SECTION:=net
  CATEGORY:=Network
  TITLE:=dae from xkrfer/main
  DEPENDS:=@aarch64 +ca-bundle +kmod-sched-core +kmod-sched-bpf +kmod-xdp-sockets-diag +kmod-veth
endef

define Package/doona
  SECTION:=net
  CATEGORY:=Network
  TITLE:=doona from xkrfer/main
  VERSION:=$(DOONA_VERSION)
  PKGARCH:=all
  DEPENDS:=+dae
endef

define Package/luci-app-dae-doona
  SECTION:=luci
  CATEGORY:=LuCI
  SUBMENU:=3. Applications
  TITLE:=LuCI service controls for dae and doona
  PKGARCH:=all
  DEPENDS:=+dae +doona +luci-base +rpcd-mod-file
endef

define Package/dae-geoip
  SECTION:=net
  CATEGORY:=Network
  TITLE:=GeoIP for dae
  PKGARCH:=all
  DEPENDS:=+dae +v2ray-geoip
endef

define Package/dae-geosite
  SECTION:=net
  CATEGORY:=Network
  TITLE:=GeoSite for dae
  PKGARCH:=all
  DEPENDS:=+dae +v2ray-geosite
endef

define Build/Prepare
	mkdir -p $(PKG_BUILD_DIR)
endef
define Build/Compile
endef

define Package/dae/conffiles
/etc/dae/
/etc/config/dae
endef

define Package/dae/install
	test -s $(CURDIR)/artifacts/dae
	$(INSTALL_DIR) $(1)/usr/bin $(1)/etc/init.d $(1)/etc/dae/config.d $(1)/usr/share/doc/dae
	$(INSTALL_BIN) $(CURDIR)/artifacts/dae $(1)/usr/bin/dae
	$(INSTALL_BIN) $(CURDIR)/dae.init $(1)/etc/init.d/dae
	$(INSTALL_DIR) $(1)/etc/config
	$(INSTALL_CONF) $(CURDIR)/dae.config $(1)/etc/config/dae
	$(CP) $(CURDIR)/config/* $(1)/etc/dae/
	chmod 700 $(1)/etc/dae $(1)/etc/dae/config.d
	chmod 600 $(1)/etc/dae/config.dae $(1)/etc/dae/config.d/*
	$(INSTALL_DATA) $(CURDIR)/artifacts/dae.LICENSE $(1)/usr/share/doc/dae/LICENSE
endef

define Package/doona/install
	test -s $(CURDIR)/artifacts/doona/index.html
	$(INSTALL_DIR) $(1)/usr/share/doona
	$(CP) $(CURDIR)/artifacts/doona/. $(1)/usr/share/doona/
endef

define Package/luci-app-dae-doona/install
	$(CP) $(CURDIR)/luci/. $(1)/
	$(INSTALL_DIR) $(1)/usr/libexec
	$(INSTALL_BIN) $(CURDIR)/dae-doona-log $(1)/usr/libexec/dae-doona-log
	$(INSTALL_BIN) $(CURDIR)/dae-doona-setboot $(1)/usr/libexec/dae-doona-setboot
endef

define Package/dae-geoip/install
	$(INSTALL_DIR) $(1)/usr/share/dae
	$(LN) ../v2ray/geoip.dat $(1)/usr/share/dae/geoip.dat
endef

define Package/dae-geosite/install
	$(INSTALL_DIR) $(1)/usr/share/dae
	$(LN) ../v2ray/geosite.dat $(1)/usr/share/dae/geosite.dat
endef

$(eval $(call BuildPackage,dae))
$(eval $(call BuildPackage,doona))
$(eval $(call BuildPackage,luci-app-dae-doona))
$(eval $(call BuildPackage,dae-geoip))
$(eval $(call BuildPackage,dae-geosite))
